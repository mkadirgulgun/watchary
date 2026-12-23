import { snapshot } from "./merge";
import { useStore } from "./store";
import { saveFile } from "./save-file";
import { toISODate } from "./format";

function cell(value: unknown) {
  const text = String(value ?? "").replace(/^[\s]*[=+@-]/, (s) => "'" + s);
  return '"' + text.replace(/"/g, '""') + '"';
}

export async function exportLibrary(format: "json" | "csv") {
  const data = snapshot(useStore.getState());
  const rows: unknown[][] = [
    [
      "Name",
      "Year",
      "Type",
      "TMDB ID",
      "Rating",
      "Watched Date",
      "Episode",
      "Minutes",
      "Status",
      "Favorite",
    ],
  ];
  const date = (t?: number | null) => (t ? toISODate(new Date(t)) : "");
  for (const e of Object.values(data.entries)) {
    const r = e.ref;
    const common = [r.title, r.year, r.type, r.id];
    const status = e.status ?? (e.watched ? "watched" : e.watchlist ? "planned" : "");
    if (r.type === "movie") {
      for (const t of e.watchDates?.length ? e.watchDates : [e.watchedAt])
        rows.push([...common, e.rating, date(t), "", e.runtime, status, e.favorite]);
    } else {
      rows.push([...common, e.rating, "", "", "", status, e.favorite]);
      const runs = [
        ...(e.previousRuns ?? []),
        { dates: data.episodes[r.key] ?? {}, durations: data.durations[r.key] ?? {} },
      ];
      for (const run of runs)
        for (const [k, t] of Object.entries(run.dates))
          rows.push([
            ...common,
            data.episodeNotes[r.key]?.[k]?.rating,
            date(t),
            k,
            run.durations[k] ?? e.runtime,
            status,
            e.favorite,
          ]);
    }
  }
  const content =
    format === "json"
      ? JSON.stringify({ version: 1, library: data }, null, 2)
      : "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  await saveFile(
    "watchary-" + toISODate(new Date()) + "." + format,
    content,
    format === "json" ? "application/json" : "text/csv",
  );
}
