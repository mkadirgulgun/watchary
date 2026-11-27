import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

// OMDb: IMDb, Rotten Tomatoes ve Metacritic puanları.
// Ücretsiz anahtar günde 1000 istekle sınırlı; bu yüzden her yapımın puanı
// bir gün boyunca cihazda saklanır. Anahtar yoksa hiçbir şey gösterilmez.
const KEY = process.env.EXPO_PUBLIC_OMDB_KEY;
const CACHE_MS = 24 * 60 * 60 * 1000;
const PREFIX = "omdb:";

export type ExternalRatings = {
  imdbId: string;
  /** "8.8" (10 üzerinden) */
  imdb: string | null;
  /** "1.234.567" oy sayısı */
  imdbVotes: string | null;
  /** "87%" */
  rottenTomatoes: string | null;
  /** "74" (100 üzerinden) */
  metacritic: string | null;
};

type RawOmdb = {
  Response?: string;
  imdbRating?: string;
  imdbVotes?: string;
  Metascore?: string;
  Ratings?: { Source: string; Value: string }[];
};

const memory = new Map<string, ExternalRatings | null>();

const clean = (v: string | undefined | null) =>
  v && v !== "N/A" ? v : null;

export async function getExternalRatings(
  imdbId: string,
): Promise<ExternalRatings | null> {
  if (!KEY) return null;
  if (memory.has(imdbId)) return memory.get(imdbId) ?? null;

  try {
    const stored = await AsyncStorage.getItem(PREFIX + imdbId);
    if (stored) {
      const { at, data } = JSON.parse(stored) as {
        at: number;
        data: ExternalRatings | null;
      };
      if (Date.now() - at < CACHE_MS) {
        memory.set(imdbId, data);
        return data;
      }
    }
  } catch {
    // Bozuk önbellek kaydı: yeniden çekilir.
  }

  const res = await fetch(
    `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&apikey=${KEY}`,
  );
  // Geçersiz anahtar ya da kota dolması: sessizce vazgeç, önbelleğe yazma.
  if (!res.ok) return null;
  const raw = (await res.json()) as RawOmdb;

  let data: ExternalRatings | null = null;
  if (raw.Response === "True") {
    const source = (name: string) =>
      clean(raw.Ratings?.find((r) => r.Source === name)?.Value);
    data = {
      imdbId,
      imdb: clean(raw.imdbRating),
      imdbVotes: clean(raw.imdbVotes)?.replace(/,/g, ".") ?? null,
      rottenTomatoes: source("Rotten Tomatoes"),
      metacritic: clean(raw.Metascore),
    };
    if (!data.imdb && !data.rottenTomatoes && !data.metacritic) data = null;
  }

  memory.set(imdbId, data);
  AsyncStorage.setItem(
    PREFIX + imdbId,
    JSON.stringify({ at: Date.now(), data }),
  ).catch(() => {});
  return data;
}

/** Puanlar gelene kadar null döner; hata olursa da null kalır. */
export function useExternalRatings(imdbId: string | null) {
  // Sonuç hangi kimliğe ait, onunla birlikte tutulur: başka bir yapıma
  // geçince eski puanlar bir an bile görünmez.
  const [state, setState] = useState<{ id: string; data: ExternalRatings | null } | null>(null);

  useEffect(() => {
    if (!imdbId || !KEY) return;
    let alive = true;
    getExternalRatings(imdbId)
      .then((data) => alive && setState({ id: imdbId, data }))
      .catch(() => alive && setState({ id: imdbId, data: null }));
    return () => {
      alive = false;
    };
  }, [imdbId]);

  if (!imdbId) return null;
  if (state?.id === imdbId) return state.data;
  return memory.get(imdbId) ?? null;
}
