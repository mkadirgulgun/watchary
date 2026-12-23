-- Watchary v1.1 ve sonrası. schema-all.sql ile kurulu projelerde bir kez çalıştır.
create or replace function public.patch_library(expected timestamptz, ops jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare doc jsonb; op jsonb; p text[];
begin
 select data into doc from public.library where user_id=auth.uid() and updated_at=expected for update;
 if not found then return false; end if;
 for op in select jsonb_array_elements(ops) loop
   p:=array(select jsonb_array_elements_text(op->'path'));
   if cardinality(p)=2 and not (doc ? p[1]) then doc:=jsonb_set(doc,p[1:1],'{}'); end if;
   if op ? 'value' then doc:=jsonb_set(doc,p,op->'value'); else doc:=doc #- p; end if;
 end loop;
 update public.library set data=doc, updated_at=clock_timestamp() where user_id=auth.uid();
 return true;
end $$;
revoke all on function public.patch_library(timestamptz,jsonb) from public, anon;
grant execute on function public.patch_library(timestamptz,jsonb) to authenticated;

create or replace function public.delete_my_account()
returns void language sql security definer set search_path='' as $$
 delete from auth.users where id=auth.uid();
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Gizlilik ve iki kişilik ortak listeler
alter table public.profiles add column if not exists is_private boolean not null default false;
create table if not exists public.blocks (
  owner uuid not null references public.profiles on delete cascade,
  target uuid not null references public.profiles on delete cascade,
  handle text not null default '',
  primary key(owner,target), check(owner<>target)
);
alter table public.blocks add column if not exists handle text not null default '';
create table if not exists public.reports (
  owner uuid not null references public.profiles on delete cascade,
  target uuid not null references public.profiles on delete cascade,
  reason text not null check(char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(),
  primary key(owner,target), check(owner<>target)
);
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
drop policy if exists manage_blocks on public.blocks;
create policy manage_blocks on public.blocks for all to authenticated using (owner=auth.uid()) with check(owner=auth.uid());
drop policy if exists file_report on public.reports;
create policy file_report on public.reports for insert to authenticated with check(owner=auth.uid());

create or replace function public.visible_profile(person uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select person=auth.uid() or (
 exists(select 1 from public.profiles where id=person and not is_private)
 and not exists(select 1 from public.blocks b where (b.owner=person and b.target=auth.uid()) or (b.owner=auth.uid() and b.target=person)));
$$;
revoke all on function public.visible_profile(uuid) from public, anon;
grant execute on function public.visible_profile(uuid) to authenticated;
drop policy if exists profile_visibility on public.profiles;
create policy profile_visibility on public.profiles as restrictive for select to authenticated using(public.visible_profile(id));
drop policy if exists review_visibility on public.reviews;
create policy review_visibility on public.reviews as restrictive for select to authenticated using(public.visible_profile(user_id));
drop policy if exists activity_visibility on public.activities;
create policy activity_visibility on public.activities as restrictive for select to authenticated using(public.visible_profile(user_id));
drop policy if exists follow_visibility on public.follows;
create policy follow_visibility on public.follows as restrictive for select to authenticated using(public.visible_profile(follower_id) and public.visible_profile(following_id));
drop policy if exists follow_check on public.follows;
create policy follow_check on public.follows as restrictive for insert to authenticated with check(public.visible_profile(following_id));
drop policy if exists comment_visibility on public.review_comments;
create policy comment_visibility on public.review_comments as restrictive for select to authenticated using(public.visible_profile(user_id) and exists(select 1 from public.reviews r where r.id=review_id));
drop policy if exists comment_check on public.review_comments;
create policy comment_check on public.review_comments as restrictive for insert to authenticated with check(exists(select 1 from public.reviews r where r.id=review_id));
drop policy if exists like_visibility on public.review_likes;
create policy like_visibility on public.review_likes as restrictive for select to authenticated using(public.visible_profile(user_id) and exists(select 1 from public.reviews r where r.id=review_id));
drop policy if exists like_check on public.review_likes;
create policy like_check on public.review_likes as restrictive for insert to authenticated with check(exists(select 1 from public.reviews r where r.id=review_id));

create or replace function public.friends(peer uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.follows where follower_id=auth.uid() and following_id=peer)
 and exists(select 1 from public.follows where follower_id=peer and following_id=auth.uid());
$$;
revoke all on function public.friends(uuid) from public, anon;
grant execute on function public.friends(uuid) to authenticated;

create table if not exists public.pair_picks (
 id uuid primary key default gen_random_uuid(),
 owner uuid not null references public.profiles on delete cascade,
 peer uuid not null references public.profiles on delete cascade,
 media_key text not null check(media_key ~ '^(movie|tv):[0-9]+$'),
 title text not null check(char_length(title) between 1 and 300),
 created_at timestamptz not null default now(), check(owner<>peer)
);
create unique index if not exists pair_title on public.pair_picks(least(owner,peer),greatest(owner,peer),media_key);
create table if not exists public.pair_votes (
 pick uuid not null references public.pair_picks on delete cascade,
 voter uuid not null references public.profiles on delete cascade, primary key(pick,voter)
);
alter table public.pair_picks enable row level security;
alter table public.pair_votes enable row level security;
drop policy if exists pair_read on public.pair_picks;
create policy pair_read on public.pair_picks for select to authenticated using(
 (owner=auth.uid() and public.friends(peer)) or (peer=auth.uid() and public.friends(owner)));
drop policy if exists pair_add on public.pair_picks;
create policy pair_add on public.pair_picks for insert to authenticated with check(owner=auth.uid() and public.friends(peer));
drop policy if exists pair_remove on public.pair_picks;
create policy pair_remove on public.pair_picks for delete to authenticated using(owner=auth.uid());
drop policy if exists vote_read on public.pair_votes;
create policy vote_read on public.pair_votes for select to authenticated using(exists(select 1 from public.pair_picks p where p.id=pick));
drop policy if exists vote_add on public.pair_votes;
create policy vote_add on public.pair_votes for insert to authenticated with check(voter=auth.uid() and exists(select 1 from public.pair_picks p where p.id=pick));
drop policy if exists vote_remove on public.pair_votes;
create policy vote_remove on public.pair_votes for delete to authenticated using(voter=auth.uid());

-- API izinleri. Yukarıdaki satır politikaları her işlemde ayrıca denetlenir.
revoke all on public.blocks,public.reports,public.pair_picks,public.pair_votes from anon, authenticated;
grant select,insert,delete on public.blocks,public.pair_picks,public.pair_votes to authenticated;
grant insert on public.reports to authenticated;
grant select,insert,update,delete on public.library,public.profiles,public.reviews to authenticated;
grant select,insert,delete on public.follows,public.review_comments,public.review_likes,public.activities to authenticated;
