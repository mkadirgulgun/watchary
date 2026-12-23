import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuth } from "./auth-store";
import { ensureProfile, reviewToRow } from "./community";
import { changes, hasGuestData, Library, normalize, reconcile, snapshot } from "./merge";
import { activityToRow, loadFollowing } from "./social";
import { initialState, useHydrated, useStore } from "./store";
import { supabase } from "./supabase";

let flush: (() => Promise<boolean>) | undefined;
let mergeGuest: (() => void) | undefined;
export const flushCloudSync = () => flush?.() ?? Promise.resolve(false);
export const acceptGuest = () => mergeGuest?.();
export async function cancelGuest() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) console.warn("Çıkış yapılamadı", error.message);
}

async function publish(uid: string, from: Library, to: Library) {
  const before = from.reviews.filter((r) => !r.private);
  const after = to.reviews.filter((r) => !r.private);
  const oldIds = new Set(before.map((r) => r.id));
  const newIds = new Set(after.map((r) => r.id));
  const added = after.filter((r) => !oldIds.has(r.id));
  const removed = before.filter((r) => !newIds.has(r.id)).map((r) => r.id);
  if (added.length)
    await supabase
      .from("reviews")
      .upsert(
        added.map((r) => reviewToRow(r, uid)),
        { ignoreDuplicates: true },
      )
      .throwOnError();
  if (removed.length)
    await supabase.from("reviews").delete().eq("user_id", uid).in("id", removed).throwOnError();
  const acts = to.activity.filter(
    (a) => a.kind !== "review" && !a.private && !from.activity.some((b) => a.id === b.id),
  );
  const gone = from.activity
    .filter((a) => a.kind !== "review" && !to.activity.some((b) => a.id === b.id))
    .map((a) => a.id);
  if (acts.length)
    await supabase
      .from("activities")
      .upsert(
        acts.map((a) => activityToRow(a, uid)),
        { ignoreDuplicates: true },
      )
      .throwOnError();
  if (gone.length)
    await supabase.from("activities").delete().eq("user_id", uid).in("id", gone).throwOnError();
}

let patchAvailable = true;
async function save(uid: string, remote: Library, next: Library, stamp?: string) {
  if (!stamp) {
    await supabase.from("library").insert({ user_id: uid, data: next }).throwOnError();
    return;
  }
  const ops = changes(remote, next);
  if (!ops.length) return;
  if (patchAvailable) {
    const { data, error } = await supabase.rpc("patch_library", { expected: stamp, ops });
    if (!error && data === true) return;
    if (error?.code !== "PGRST202") throw error ?? new Error("Kayıt değişti");
    patchAvailable = false;
  }
  await supabase
    .from("library")
    .update({ data: next, updated_at: new Date().toISOString() })
    .eq("user_id", uid)
    .eq("updated_at", stamp)
    .select("user_id")
    .single()
    .throwOnError();
}

export function useCloudSync() {
  const uid = useAuth((s) => s.session?.user.id);
  const hydrated = useHydrated();
  useEffect(() => {
    if (!uid || !hydrated) return;
    let closed = false,
      applying = false,
      initialized = false;
    const current = () => !closed && useAuth.getState().session?.user.id === uid;
    let timer: ReturnType<typeof setTimeout>;
    let flight: Promise<boolean> | undefined;
    let version = 0,
      attempts = 0;
    const start = useStore.getState();
    if (start.ownerId && start.ownerId !== uid) {
      useAuth.setState({ connection: "other" });
      return;
    }
    let allowed = !!start.ownerId || !hasGuestData(snapshot(start));
    const schedule = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => void run(), ms);
    };
    const cycle = async () => {
      if (!current() || !allowed) return false;
      useAuth.setState({ connection: "waiting" });
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const { data } = await Promise.resolve(
          supabase
            .from("library")
            .select("data,updated_at")
            .eq("user_id", uid)
            .abortSignal(controller.signal)
            .maybeSingle()
            .throwOnError(),
        ).finally(() => clearTimeout(timeout));
        if (!current()) return false;
        const state = useStore.getState();
        const base: Library | null = state.baseline ? JSON.parse(state.baseline) : null;
        const remote = normalize(data?.data ?? {});
        const local = snapshot(state);
        const next = data ? reconcile(base, local, remote) : { ...local };
        if (!state.ownerId) {
          const guestIds = new Set(local.reviews.map((r) => r.id));
          next.reviews = next.reviews.map((r) => (guestIds.has(r.id) ? { ...r, private: true } : r));
          next.activity = [
            ...local.activity,
            ...remote.activity.filter((r) => !local.activity.some((l) => l.id === r.id)),
          ].slice(0, 300);
          if (!base)
            next.activity = next.activity.map((a) =>
              local.activity.some((l) => a.id === l.id) ? { ...a, private: true } : a,
            );
        }
        applying = true;
        useStore.setState({ ...next, ownerId: uid, baseline: JSON.stringify(base ?? remote) });
        applying = false;
        useAuth.setState({ synced: true });
        const v = version;
        if (!initialized) {
          await ensureProfile(uid);
          if (!current()) return false;
          void loadFollowing().catch(() => {});
          initialized = true;
        }
        await save(uid, remote, next, data?.updated_at);
        if (!current()) return false;
        await publish(uid, base ?? remote, next);
        if (!current()) return false;
        applying = true;
        useStore.setState({ baseline: JSON.stringify(next) });
        applying = false;
        attempts = 0;
        if (v !== version) {
          schedule(1000);
          return false;
        }
        useAuth.setState({ connection: "saved" });
        return true;
      } catch {
        if (current()) {
          applying = false;
          useAuth.setState({ connection: "offline", synced: true });
          schedule(Math.min(60000, 3000 * 2 ** attempts++));
        }
        return false;
      }
    };
    function run(): Promise<boolean> {
      clearTimeout(timer);
      return (flight ??= cycle().finally(() => {
        flight = undefined;
      }));
    }
    flush = async () => {
      if (flight) await flight;
      if (!current()) return false;
      if (useAuth.getState().connection === "saved") return true;
      return run();
    };
    const unsub = useStore.subscribe(() => {
      if (!current() || applying) return;
      version++;
      useAuth.setState({ connection: "waiting" });
      schedule(1500);
    });
    const sub = AppState.addEventListener("change", (s) => {
      if (current() && allowed && (s === "active" || useAuth.getState().connection !== "saved"))
        void run();
    });
    mergeGuest = () => {
      allowed = true;
      void run();
    };
    if (allowed) void run();
    else useAuth.setState({ connection: "merge" });
    return () => {
      closed = true;
      clearTimeout(timer);
      unsub();
      sub.remove();
      flush = undefined;
      mergeGuest = undefined;
    };
  }, [uid, hydrated]);
}

export function clearLocalAccount() {
  useStore.setState({ ...initialState });
}
