import { Session } from "@supabase/supabase-js";
import { create } from "zustand";

import { supabase } from "./supabase";

type AuthState = {
  session: Session | null;
  /** Kayıtlı oturum okunana kadar false */
  ready: boolean;
  /** Giriş yapıldıysa, buluttaki veri çekilene kadar false */
  synced: boolean;
  connection?: "waiting" | "saved" | "offline" | "merge" | "other";
};

export const useAuth = create<AuthState>(() => ({ session: null, ready: false, synced: false }));

supabase.auth.getSession().then(({ data }) => {
  if (!useAuth.getState().ready) useAuth.setState({ session: data.session, ready: true });
});
supabase.auth.onAuthStateChange((_event, session) => {
  const changed = useAuth.getState().session?.user.id !== session?.user.id;
  useAuth.setState({
    session,
    ready: true,
    ...(changed ? { synced: false, connection: undefined } : {}),
  });
});
