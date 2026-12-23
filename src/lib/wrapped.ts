import type { State } from "./store";
import { toISODate } from "./format";
import { GENRES } from "./tmdb";

const moods: Record<string, string> = {
  loved: "Bayıldım",
  funny: "Güldürdü",
  shocked: "Şok oldum",
  moved: "Duygulandım",
  tense: "Gerildim",
  confused: "Aklım karıştı",
  angry: "Sinirlendim",
  bored: "Sıkıldım",
};
const top = (map: Record<string, number>) => Object.entries(map).sort((a, b) => b[1] - a[1])[0]?.[0];
function bump(map: Record<string, number>, key?: string) {
  if (key) map[key] = (map[key] ?? 0) + 1;
}

export function wrap(
  data: Pick<State, "entries" | "episodes" | "durations" | "episodeNotes">,
  year: number,
  month?: number,
) {
  const days: Record<string, number> = {},
    genres: Record<string, number> = {},
    feelings: Record<string, number> = {},
    actors: Record<string, number> = {};
  const episodeDays: Record<string, number> = {};
  const months = Array<number>(12).fill(0);
  let movies = 0,
    episodes = 0,
    minutes = 0,
    estimated = false,
    peak = 0,
    best = "";
  const keys: string[] = [];
  for (const [key, e] of Object.entries(data.entries)) {
    const add = (t: number, duration?: number | null, ek?: string) => {
      const date = new Date(t);
      if (date.getFullYear() !== year || (month !== undefined && month !== date.getMonth())) return;
      if (!duration) estimated = true;
      minutes += duration || (ek ? 45 : 110);
      months[date.getMonth()]++;
      bump(days, toISODate(date));
      for (const g of e.ref.genreIds) bump(genres, GENRES[g]);
      if (e.rating && e.rating > peak) {
        peak = e.rating;
        best = e.ref.title;
      }
      if (ek) {
        episodes++;
        bump(episodeDays, toISODate(date));
        const note = data.episodeNotes[key]?.[ek];
        for (const feeling of note?.feelings ?? []) bump(feelings, moods[feeling]);
        bump(actors, note?.favoriteActor?.name);
      } else movies++;
      keys.push(key);
    };
    if (e.ref.type === "movie" && e.watched) {
      for (const t of e.watchDates?.length ? e.watchDates : e.watchedAt ? [e.watchedAt] : [])
        add(t, e.runtime);
    }
    for (const run of [
      ...(e.previousRuns ?? []),
      { dates: data.episodes[key] ?? {}, durations: data.durations[key] ?? {} },
    ]) {
      for (const [ek, t] of Object.entries(run.dates)) add(t, run.durations[ek], ek);
    }
  }
  return {
    movies,
    episodes,
    minutes,
    estimated,
    days,
    months,
    genre: top(genres),
    actor: top(actors),
    mood: top(feelings),
    busiest: top(episodeDays),
    peak,
    best,
    keys,
  };
}

export function credits(
  keys: string[],
  byKey: Record<string, { cast: { name: string }[]; director: string | null }>,
) {
  const actors: Record<string, number> = {},
    directors: Record<string, number> = {};
  for (const key of keys) {
    const item = byKey[key];
    if (!item) continue;
    for (const c of item.cast) bump(actors, c.name);
    bump(directors, item.director ?? undefined);
  }
  return { actor: top(actors), director: top(directors) };
}
