import type { Review, State } from "./store";
export function compatibility(entries: State["entries"], reviews: Review[]) {
  const unique = new Map<string, Review>();
  for (const r of reviews) if (!unique.has(r.ref.key) && r.season === null) unique.set(r.ref.key, r);
  let films = 0,
    shows = 0,
    favorites = 0,
    ratings = 0,
    match = 0;
  for (const [key, review] of unique) {
    const e = entries[key];
    if (!e || !(e.watched || e.rating || e.favorite || e.status === "active")) continue;
    if (e.ref.type === "movie") films++;
    else shows++;
    if (e.favorite && review.liked) favorites++;
    if (e.rating && review.rating) {
      ratings++;
      match += 1 - Math.abs(e.rating - review.rating) / 4.5;
    }
  }
  return {
    films,
    shows,
    favorites,
    ratings,
    score: ratings ? Math.round((100 * match) / ratings) : null,
  };
}
