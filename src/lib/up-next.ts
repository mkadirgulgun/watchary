import { todayISO } from "./format";
import { getDetails, getSeason } from "./tmdb";
import { episodeKey, EpisodeInfo, MediaDetails, MediaRef } from "./types";

export type UpNextItem = {
  show: MediaDetails;
  /** Yayınlanmış ama izlenmemiş ilk bölüm. Yetişilmişse null. */
  next: EpisodeInfo | null;
  seasonWatched: number;
  seasonTotal: number;
  /** Yayınlanmış ama izlenmemiş toplam bölüm sayısı. */
  remainingMinutes: number;
  behind: number;
};

/**
 * Bir dizi için "sıradaki bölüm" bilgisini hesaplar.
 * `watched`: { "1x3": zamanDamgası } biçiminde izlenen bölümler.
 */
export async function computeUpNext(
  ref: MediaRef,
  watched: Record<string, number>,
): Promise<UpNextItem> {
  const show = await getDetails("tv", ref.id);
  const today = todayISO();
  const seasonLists = await Promise.all(
    show.seasons.map((s) =>
      Array.from({ length: s.episodeCount }, (_, i) => watched[episodeKey(s.number, i + 1)]).every(
        Boolean,
      )
        ? Promise.resolve([])
        : getSeason(ref.id, s.number),
    ),
  );

  let next: EpisodeInfo | null = null;
  let remainingMinutes = 0;
  let behind = 0;
  for (const eps of seasonLists) {
    for (const e of eps) {
      const aired = !!e.airDate && e.airDate <= today;
      if (aired && !watched[episodeKey(e.season, e.number)]) {
        behind += 1;
        remainingMinutes += e.runtime ?? show.runtime ?? 45;
        if (!next) next = e;
      }
    }
  }

  // Gösterilecek sezon: sıradaki bölümün sezonu, yoksa son sezon.
  const focusSeason = next ? next.season : (show.seasons[show.seasons.length - 1]?.number ?? 1);
  const focusEps = seasonLists.find((l) => l[0]?.season === focusSeason) ?? [];
  const total = focusEps.length || show.seasons.find((s) => s.number === focusSeason)?.episodeCount || 0;
  const seasonWatched = !focusEps.length
    ? total
    : focusEps.filter((e) => watched[episodeKey(e.season, e.number)]).length;

  return {
    show,
    next,
    seasonWatched,
    seasonTotal: total,
    remainingMinutes,
    behind,
  };
}
