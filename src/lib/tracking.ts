import type { Entry } from "./store";

export const statuses = {
  active: "İzliyorum",
  paused: "Ara verdim",
  completed: "Tamamladım",
  dropped: "Bıraktım",
  planned: "İzleyeceğim",
  rewatch: "Tekrar izliyorum",
} as const;
export type Tracking = keyof typeof statuses;

export function statusOf(
  entry: Entry | undefined,
  episodes?: Record<string, number>,
): Tracking | undefined {
  if (!entry) return;
  if (entry.status) return entry.status;
  if (entry.watched) return "completed";
  if (episodes && Object.keys(episodes).length) return "active";
  if (entry.watchlist) return "planned";
}

export function isTracked(e: Entry, eps?: Record<string, number>) {
  const status = statusOf(e, eps);
  return e.ref.type === "tv" && (status === "active" || status === "rewatch" || status === "planned");
}
