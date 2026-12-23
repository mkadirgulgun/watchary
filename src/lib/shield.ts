import { useStore, Review } from "./store";
import { episodeKey } from "./types";
export function useShield(review?: Review) {
  return useStore(
    (s) =>
      !!(
        s.preferences.spoilers &&
        review &&
        review.season != null &&
        review.episode != null &&
        !s.episodes[review.ref.key]?.[episodeKey(review.season, review.episode)]
      ),
  );
}
