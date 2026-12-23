import { initialState, State } from "./store";

export type Library = Omit<State, "baseline" | "ownerId">;
export function snapshot(s: State): Library {
  const data = Object.fromEntries(
    Object.keys(initialState)
      .filter((k) => k !== "baseline" && k !== "ownerId")
      .map((k) => [k, s[k as keyof State]]),
  ) as Library;
  return data;
}

export function normalize(raw: Partial<Library>): Library {
  const defaults = snapshot(initialState);
  return snapshot({
    ...initialState,
    ...raw,
    news: { ...defaults.news, ...raw.news },
    preferences: { ...defaults.preferences, ...raw.preferences },
  });
}

export function hasGuestData(s: Library) {
  return !!(
    Object.keys(s.entries).length ||
    s.reviews.length ||
    s.lists.length ||
    Object.keys(s.reminders).length ||
    s.preferences.pins.length ||
    s.preferences.platforms.length
  );
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

function merge(base: unknown, local: unknown, remote: unknown): unknown {
  if (same(local, base)) return remote;
  if (same(remote, base) || same(local, remote)) return local;
  if (record(local) && record(remote)) {
    const old = record(base) ? base : {};
    const keys = new Set([...Object.keys(remote), ...Object.keys(local)]);
    const values: [string, unknown][] = [];
    for (const k of keys) {
      const v = merge(old[k], local[k], remote[k]);
      if (v !== undefined) values.push([k, v]);
    }
    return Object.fromEntries(values);
  }
  if (Array.isArray(local) && Array.isArray(remote)) {
    const items = [...local, ...remote];
    if (items.length && items.every((v) => record(v) && (v.key || v.id))) {
      const byId = (xs: { key?: string; id?: string }[]) =>
        Object.fromEntries(xs.map((v) => [v.key ?? v.id, v]));
      const result = merge(byId(Array.isArray(base) ? base : []), byId(local), byId(remote)) as Record<
        string,
        unknown
      >;
      return Object.values(result);
    }
  }
  return local;
}

export function reconcile(base: Library | null, local: Library, remote: Library) {
  if (!base) {
    // İlk birleşimde mevcut hesabın profilini ve cihazdaki eklemeleri koru.
    const guest = { ...local, profile: remote.profile, onboarded: remote.onboarded || local.onboarded };
    const combined = normalize(merge(snapshot(initialState), guest, remote) as Library);
    combined.entries = { ...combined.entries };
    for (const [key, e] of Object.entries(local.entries)) {
      const other = remote.entries[key];
      if (!other) continue;
      const dates = [
        ...new Set([
          ...(e.watchDates ?? (e.watchedAt ? [e.watchedAt] : [])),
          ...(other.watchDates ?? (other.watchedAt ? [other.watchedAt] : [])),
        ]),
      ].sort((a, b) => a - b);
      combined.entries[key] = {
        ...other,
        ...e,
        favorite: e.favorite || other.favorite,
        watched: e.watched || other.watched,
        rating: e.rating ?? other.rating,
        runtime: e.runtime ?? other.runtime,
        watchDates: dates,
        watchedAt: dates.at(-1) ?? null,
        watchlist:
          e.ref.type === "movie" && (e.watched || other.watched)
            ? false
            : e.watchlist || other.watchlist,
      };
    }
    return combined;
  }
  return normalize(merge(base, local, remote) as Library);
}

export function changes(old: Library, next: Library) {
  const ops: { path: string[]; value?: unknown }[] = [];
  for (const key of Object.keys(next) as (keyof Library)[]) {
    const a: unknown = old[key],
      b: unknown = next[key];
    if (same(a, b)) continue;
    if (record(a) && record(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!same(a[k], b[k])) ops.push({ path: [key, k], value: b[k] });
      }
    } else ops.push({ path: [key], value: b });
  }
  return ops;
}
