import { createClient } from "@supabase/supabase-js";

export function recoveryParams(email: string, input: string, origin: string) {
  const token = input.trim();
  if (/^\d{6,10}$/.test(token)) {
    return { type: "recovery" as const, email: email.trim(), token };
  }
  try {
    const link = new URL(token);
    if (
      link.protocol !== "https:" ||
      link.origin !== origin ||
      link.username ||
      link.password ||
      link.hash ||
      link.pathname !== "/auth/v1/verify" ||
      link.searchParams.getAll("type").length !== 1 ||
      link.searchParams.get("type") !== "recovery" ||
      link.searchParams.getAll("token").length !== 1
    )
      return null;
    const hash = link.searchParams.get("token");
    if (hash && /^[a-zA-Z0-9_-]{16,256}$/.test(hash)) {
      return { type: "recovery" as const, token_hash: hash };
    }
  } catch {
    return null;
  }
  return null;
}

// Kurtarma oturumunu kütüphane eşitlemesinden ve kalıcı girişten ayrı tut.
export async function resetWithEmail(email: string, input: string, password: string) {
  const origin = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL!).origin;
  const params = recoveryParams(email, input, origin);
  if (!params) return "E-postadaki şifre sıfırlama bağlantısını veya kodu kontrol et.";
  const { auth } = createClient(origin, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: {
      storageKey: "watchary-recovery",
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  try {
    const { data, error } = await auth.verifyOtp(params);
    if (error || !data.session) return "Bağlantı veya kod geçersiz. Yeni bir e-posta iste.";
    if (data.user?.email?.toLowerCase() !== email.trim().toLowerCase()) {
      return "Bu bağlantı farklı bir e-posta adresine ait. Kendi adresinle tekrar dene.";
    }
    const change = await auth.updateUser({ password });
    if (change.error)
      return "Şifre değişmedi. Yeni bir e-posta iste ve farklı, güçlü bir şifre seç.";
    return null;
  } finally {
    await auth.signOut({ scope: "local" }).catch(() => {});
    await auth.dispose();
  }
}
