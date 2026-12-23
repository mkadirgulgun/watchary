// Aynı kütüphaneyi iki kez diske yazma. Son eşitlenmiş sürümü, yerel
// düzenlemelerden önceki değerleri saklayarak yeniden oluştur.
type Data = Record<string, unknown>;
function record(v: unknown): v is Data {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
type Change = { path: string[]; value?: unknown };
function diff(old: Data, next: Data, path: string[], result: Change[]) {
  for (const k of new Set([...Object.keys(old), ...Object.keys(next)])) {
    const before = old[k],
      after = next[k];
    if (before === after || typeof after === "function") continue;
    if (path.length < 2 && record(before) && record(after)) {
      diff(before, after, [...path, k], result);
    } else if (JSON.stringify(before) !== JSON.stringify(after)) {
      result.push({ path: [...path, k], value: before });
    }
  }
}

export function compact<T extends { baseline: string | null; ownerId: string | null }>(value: T): T {
  if (!value.baseline) return value;
  const { baseline, ownerId: _, ...next } = value;
  const ops: Change[] = [];
  diff(JSON.parse(baseline), next, [], ops);
  return { ...value, baseline: JSON.stringify(ops) };
}

export function restore<T extends { baseline: string | null; ownerId: string | null }>(value: T): T {
  if (!value.baseline?.startsWith("[")) return value;
  const { baseline, ownerId: _, ...next } = value;
  const restored: Data = JSON.parse(JSON.stringify(next));
  for (const op of JSON.parse(baseline) as Change[]) {
    let obj = restored;
    const key = op.path.at(-1);
    if (!key) continue;
    for (const parent of op.path.slice(0, -1)) {
      if (!Object.hasOwn(obj, parent) || !record(obj[parent])) throw new Error("Kayıt okunamadı.");
      obj = obj[parent] as Data;
    }
    if ("value" in op)
      Object.defineProperty(obj, key, {
        value: op.value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
    else delete obj[key];
  }
  return { ...value, baseline: JSON.stringify(restored) };
}
