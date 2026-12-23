import type { State } from "./store";
import type { MediaRef } from "./types";

export function suggest(items: MediaRef[], entries: State["entries"], episodes: State["episodes"]) {
  const weights = new Map<number, number>();
  for (const e of Object.values(entries)) {
    const boost = (e.favorite ? 3 : 0) + (e.rating != null ? e.rating - 3 : e.watched ? 0.25 : 0);
    for (const id of e.ref.genreIds) weights.set(id, (weights.get(id) ?? 0) + boost);
  }
  const score = (m: MediaRef) =>
    m.rating +
    m.genreIds.reduce((n, g) => n + (weights.get(g) ?? 0), 0) / Math.max(1, m.genreIds.length);
  return [...new Map(items.map((m) => [m.key, m])).values()]
    .filter(
      (m) =>
        !entries[m.key]?.watched &&
        !Object.keys(episodes[m.key] ?? {}).length &&
        entries[m.key]?.status !== "dropped",
    )
    .sort((a, b) => score(b) - score(a));
}
