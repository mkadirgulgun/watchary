import { useState } from "react";
import { TextInput, View } from "react-native";
import { colors } from "@/constants/theme";
import { useAuth } from "@/lib/auth-store";
import { exportLibrary } from "@/lib/export";
import { supabase } from "@/lib/supabase";
import { clearLocalAccount, flushCloudSync } from "@/lib/sync";
import { clearSocial } from "@/lib/social";
import { clearNotifications } from "@/lib/notifications";
import { AppText } from "./app-text";
import { Button } from "./button";

const input = { color: colors.text, padding: 14, borderRadius: 14, backgroundColor: colors.surfaceHigh };
export function AccountTools() {
  const [mode, setMode] = useState<"email" | "password" | "delete" | null>(null);
  const [value, setValue] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const email = useAuth((s) => s.session?.user.email);
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMsg("");
    try {
      setMsg(await action());
      setMode(null);
      setValue("");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "İşlem tamamlanamadı. Bağlantını kontrol et.");
    } finally {
      setBusy(false);
    }
  };
  const update = async () => {
    if (mode === "delete") {
      if (value !== email) throw new Error("Onay için hesabının e-postasını yaz.");
      if (!(await flushCloudSync())) throw new Error("Önce senkronizasyonu tamamla.");
      const { error } = await supabase.rpc("delete_my_account");
      if (error) throw new Error("Hesap silinemedi. Sunucu kurulumunu ve bağlantını kontrol et.");
      await supabase.auth.signOut({ scope: "local" });
      clearLocalAccount();
      clearSocial();
      clearNotifications();
      return "";
    }
    const { error } = await supabase.auth.updateUser(
      mode === "email" ? { email: value.trim() } : { password: value },
    );
    if (error) throw new Error(error.message);
    return mode === "email" ? "Onay bağlantıları için e-postanı kontrol et." : "Şifren değiştirildi.";
  };
  return (
    <View style={{ gap: 12 }}>
      {email && (
        <View style={{ gap: 10 }}>
          {(["email", "password", "delete"] as const).map((k) => (
            <Button
              key={k}
              size="sm"
              active={mode === k}
              variant="secondary"
              disabled={busy}
              label={
                { email: "E-postayı değiştir", password: "Şifremi değiştir", delete: "Hesabımı sil" }[k]
              }
              onPress={() => {
                setMode(mode === k ? null : k);
                setValue("");
                setMsg("");
              }}
            />
          ))}
          {mode && (
            <>
              {mode === "delete" && (
                <AppText color={colors.danger}>
                  Hesabın ve ona bağlı kayıtlar kalıcı olarak silinir. Onaylamak için e-postanı yaz.
                </AppText>
              )}
              <TextInput
                style={input}
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                placeholder={
                  mode === "password"
                    ? "Yeni şifre"
                    : mode === "email"
                      ? "Yeni e-posta"
                      : "Onay e-postası"
                }
                secureTextEntry={mode === "password"}
                value={value}
                onChangeText={setValue}
              />
              <Button
                disabled={
                  busy ||
                  (mode === "delete"
                    ? value !== email
                    : mode === "email"
                      ? !value.includes("@")
                      : value.length < 6)
                }
                label={mode === "delete" ? "Kalıcı olarak sil" : "Kaydet"}
                onPress={() => run(update)}
              />
            </>
          )}
        </View>
      )}
      <AppText variant="overline">Dışa aktar</AppText>
      <AppText variant="caption">
        JSON tüm günlüğünü ve profilini içerir. CSV izleme geçmişin ve puanların içindir.
      </AppText>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {(["json", "csv"] as const).map((f) => (
          <Button
            key={f}
            icon="download-outline"
            style={{ flex: 1 }}
            label={f.toUpperCase()}
            disabled={busy}
            variant="secondary"
            onPress={() =>
              run(async () => {
                await exportLibrary(f);
                return "";
              })
            }
          />
        ))}
      </View>
      {!!msg && <AppText variant="bodySmall">{msg}</AppText>}
    </View>
  );
}
