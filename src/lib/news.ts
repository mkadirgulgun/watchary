import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { sendNews } from "./alerts";
import { useAuth } from "./auth-store";
import { todayISO } from "./format";
import { useStore } from "./store";
import { supabase } from "./supabase";
import { getDetails, getPerson } from "./tmdb";
import { isTracked } from "./tracking";
import { episodeKey } from "./types";

export type NewsItem = { key: string; title: string; body: string; at: number; media: string };
type Cache = { items: NewsItem[]; seen: Record<string, string> };
export const useNews = create<{ items: NewsItem[] }>(() => ({ items: [] }));

async function check(cache: Cache, uid: string | undefined, valid: () => boolean, fast: boolean) {
  const state = useStore.getState();
  const { news, entries, preferences, episodes } = state;
  const today = todayISO();
  const added: NewsItem[] = [];
  const observe = (
    key: string,
    value: string,
    media: string,
    title: string,
    body: string,
    first = false,
  ) => {
    const prev = cache.seen[key];
    cache.seen[key] = value;
    if (value && prev !== value && (prev !== undefined || first))
      added.push({ key: key + ":" + value + ":" + Date.now(), title, body, at: Date.now(), media });
  };
  if (uid && news.suggestions) {
    const { data } = await supabase
      .from("pair_picks")
      .select("id,title,media_key,created_at")
      .eq("peer", uid)
      .order("created_at", { ascending: false })
      .limit(20);
    if (!valid()) return;
    for (const item of data ?? [])
      observe(
        "suggest:" + item.id,
        "1",
        item.media_key,
        item.title,
        "Arkadaşın ortak listenize bir öneri ekledi.",
        true,
      );
  }
  if (!fast && (news.releases || news.seasons || news.finales)) {
    const list = Object.values(entries).filter((e) =>
      e.ref.type === "movie"
        ? news.releases && e.watchlist
        : (news.seasons || news.finales) && isTracked(e, episodes[e.ref.key]),
    );
    for (let i = 0; i < list.length && valid(); i += 3)
      await Promise.all(
        list.slice(i, i + 3).map(async ({ ref }) => {
          try {
            const info = await getDetails(ref.type, ref.id);
            if (ref.type === "movie") {
              const providers = info.providers.filter(
                (p) =>
                  p.kind === "flatrate" &&
                  (!preferences.platforms.length || preferences.platforms.includes(String(p.id))),
              );
              observe(
                "release:" + ref.key,
                providers
                  .map((p) => p.name)
                  .sort()
                  .join(", "),
                ref.key,
                ref.title,
                "Şimdi izleyebilirsin • " + providers.map((p) => p.name).join(", "),
              );
            } else {
              const last = info.seasons.at(-1);
              if (!last) return;
              if (news.seasons)
                observe(
                  "season:" + ref.key,
                  String(last.number),
                  ref.key,
                  ref.title,
                  "Yeni sezon • " + last.number + ". sezon",
                );
              const done = episodes[ref.key] ?? {};
              const oneLeft =
                last.episodeCount > 1 &&
                !done[episodeKey(last.number, last.episodeCount)] &&
                Array.from(
                  { length: last.episodeCount - 1 },
                  (_, i) => done[episodeKey(last.number, i + 1)],
                ).every(Boolean);
              if (news.finales && oneLeft)
                observe(
                  "final:" + ref.key,
                  String(last.number),
                  ref.key,
                  ref.title,
                  "Sezonun son bölümüne geldin.",
                  true,
                );
            }
          } catch {
            /* Son bilinen durumu koru. */
          }
        }),
      );
  }
  if (!fast && news.actors) {
    const actors = new Map<number, string>();
    for (const notes of Object.values(state.episodeNotes))
      for (const note of Object.values(notes)) {
        const a = note.favoriteActor;
        if (a) actors.set(a.id, a.name);
      }
    for (const [id, name] of actors) {
      if (!valid()) return;
      try {
        const person = await getPerson(id);
        const latest = person.credits
          .filter((c) => c.type === "movie" && c.releaseDate && c.releaseDate <= today)
          .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))[0];
        observe(
          "actor:" + id,
          latest?.key ?? "",
          latest?.key ?? "",
          name,
          "Yeni film • " + latest?.title,
        );
      } catch {
        /* Sonraki kontrolde tekrar dene. */
      }
    }
  }
  if (!valid()) return;
  cache.items = [...added, ...cache.items].slice(0, 40);
  useNews.setState({ items: cache.items });
  if (added.length)
    await sendNews(
      added[0].title,
      added.length > 1 ? added.length + " yeni bildirim" : added[0].body,
    ).catch(() => {});
}

export function useNewsPolling() {
  const uid = useAuth((s) => s.session?.user.id);
  const news = useStore((s) => s.news);
  const onboarded = useStore((s) => s.onboarded);
  const platforms = useStore((s) => s.preferences.platforms);
  const signature = JSON.stringify([news, platforms]);
  useEffect(() => {
    let closed = false,
      busy = false,
      last = 0;
    const key = "watchary-news:" + (uid ?? "guest");
    useNews.setState({ items: [] });
    if (!onboarded) {
      void AsyncStorage.removeItem(key).catch(() => {});
      return;
    }
    const refresh = async () => {
      if (closed || busy || AppState.currentState === "background") return;
      busy = true;
      try {
        const raw = await AsyncStorage.getItem(key);
        if (closed) return;
        const cache: Cache = raw ? JSON.parse(raw) : { items: [], seen: {} };
        useNews.setState({ items: cache.items });
        const fast = Date.now() - last < 6 * 3600000;
        await check(cache, uid, () => !closed, fast);
        if (!closed) {
          if (!fast) last = Date.now();
          await AsyncStorage.setItem(key, JSON.stringify(cache));
        }
      } catch {
        /* Önbellek yoksa sosyal bildirimler yine çalışır. */
      } finally {
        busy = false;
      }
    };
    void refresh();
    const timer = setInterval(refresh, 300000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void refresh();
    });
    return () => {
      closed = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [uid, signature, onboarded]);
}
