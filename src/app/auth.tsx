import { useStore } from "@/lib/store";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Logo } from "@/components/logo";
import { APP_NAME } from "@/constants/app";
import { colors, fonts, radius, spacing, noOutline } from "@/constants/theme";
import { resetWithEmail } from "@/lib/recovery";
import { signIn, signUp } from "@/lib/auth";
import { supabase, supabaseConfigured } from "@/lib/supabase";

export default function AuthScreen() {
  const locked = useStore((s) => !!s.ownerId);
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  const [recover, setRecover] = useState(false);
  const [code, setCode] = useState("");
  const [resetDone, setResetDone] = useState(false);
  const requestCode = async () => {
    setResetDone(false);
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setBusy(false);
    if (error) setError(error.message);
    else {
      setPassword("");
      setCode("");
      setRecover(true);
      setError(null);
    }
  };
  const closeRecovery = () => {
    setCode("");
    setPassword("");
    setRecover(false);
    setError(null);
  };
  const verify = async () => {
    if (busy || !code.trim() || password.length < 6) return;
    setBusy(true);
    setError(null);
    try {
      const issue = await resetWithEmail(email, code, password);
      if (issue) setError(issue);
      else {
        closeRecovery();
        setResetDone(true);
      }
    } catch {
      setError("İşlem tamamlanamadı. Bağlantını kontrol edip tekrar dene.");
    } finally {
      setBusy(false);
    }
  };
  const isRegister = mode === "register";
  const canSubmit = email.includes("@") && password.length >= 6 && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const result = isRegister ? await signUp(email, password) : await signIn(email, password);
    setBusy(false);
    if (result === "confirm") setConfirmSent(true);
    else if (result) setError(result);
    // Başarılı girişte oturum değişir, yönlendirmeyi kök düzen yapar.
  };

  const switchMode = () => {
    if (recover) closeRecovery();
    setResetDone(false);
    setMode(isRegister ? "login" : "register");
    setError(null);
    setConfirmSent(false);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.xxl, paddingBottom: insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {router.canGoBack() && (
          <Pressable
            style={styles.close}
            onPress={() => router.back()}
            hitSlop={10}
            accessibilityLabel="Kapat"
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
        )}
        <View style={styles.hero}>
          <Logo size={84} />
          <AppText variant="display">{APP_NAME}</AppText>
          <AppText variant="body" color={colors.textSecondary} style={styles.center}>
            Film ve dizi günlüğün, her cihazında seninle.
          </AppText>
        </View>

        {locked && (
          <AppText variant="bodySmall">
            Oturumun sona erdi. Cihazdaki kayıtlarını açmak için aynı hesapla yeniden giriş yap.
          </AppText>
        )}
        {!supabaseConfigured && (
          <View style={styles.notice}>
            <AppText variant="bodySmall" color={colors.danger}>
              Supabase ayarları bulunamadı. .env dosyasındaki EXPO_PUBLIC_SUPABASE_URL ve
              EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY değerlerini kontrol et, sonra sunucuyu yeniden
              başlat.
            </AppText>
          </View>
        )}

        <View style={styles.form}>
          <AppText variant="headline">
            {recover ? "Şifreni yenile" : isRegister ? "Hesap oluştur" : "Giriş yap"}
          </AppText>

          <View style={styles.field}>
            <AppText variant="overline">E-posta</AppText>
            <TextInput
              value={email}
              editable={!busy && !recover}
              onChangeText={setEmail}
              placeholder="ornek@mail.com"
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              style={styles.input}
            />
          </View>

          {recover ? (
            <>
              <AppText variant="bodySmall">
                E-postadaki “Reset password” bağlantısını açmadan kopyalayıp aşağıya yapıştır.
                E-postada kod varsa onu da kullanabilirsin. Bağlantıyı veya kodu kimseyle paylaşma.
              </AppText>
              <TextInput
                style={styles.input}
                value={code}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder="Kurtarma bağlantısı veya kod"
                placeholderTextColor={colors.textTertiary}
                onChangeText={setCode}
              />
              <TextInput
                style={styles.input}
                value={password}
                secureTextEntry
                textContentType="newPassword"
                placeholder="Yeni şifre (en az 6 karakter)"
                placeholderTextColor={colors.textTertiary}
                onChangeText={setPassword}
              />
              <Button
                label="Şifremi yenile"
                disabled={!code.trim() || !canSubmit}
                onPress={verify}
              />
              <Button variant="ghost" label="Girişe dön" disabled={busy} onPress={closeRecovery} />
            </>
          ) : (
            <View style={styles.field}>
              <AppText variant="overline">Şifre</AppText>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="En az 6 karakter"
                placeholderTextColor={colors.textTertiary}
                secureTextEntry
                autoCapitalize="none"
                textContentType={isRegister ? "newPassword" : "password"}
                onSubmitEditing={submit}
                style={styles.input}
              />
            </View>
          )}
          {!isRegister && (
            <Button
              size="sm"
              variant="ghost"
              label={recover ? "E-postayı tekrar gönder" : "Şifremi unuttum"}
              disabled={!supabaseConfigured || busy || !email.includes("@")}
              onPress={requestCode}
            />
          )}

          {resetDone && !error && (
            <AppText variant="bodySmall">
              Şifren yenilendi. Yeni şifrenle giriş yapabilirsin.
            </AppText>
          )}
          {!!error && (
            <AppText variant="bodySmall" color={colors.danger}>
              {error}
            </AppText>
          )}
          {confirmSent && (
            <View style={styles.notice}>
              <AppText variant="bodySmall" color={colors.primaryLight}>
                Hesabın oluşturuldu. E-postana bir onay bağlantısı gönderdik. Onayladıktan sonra
                giriş yapabilirsin.
              </AppText>
            </View>
          )}

          {!recover && (
            <Button
              label={busy ? "Bekle..." : isRegister ? "Kayıt ol" : "Giriş yap"}
              onPress={submit}
              disabled={!canSubmit}
            />
          )}

          <Pressable disabled={busy} onPress={switchMode} hitSlop={8} style={styles.switch}>
            <AppText variant="bodySmall">
              {isRegister ? "Zaten hesabın var mı? " : "Hesabın yok mu? "}
              <AppText variant="label" color={colors.primary}>
                {isRegister ? "Giriş yap" : "Kayıt ol"}
              </AppText>
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, gap: spacing.xl },
  hero: { alignItems: "center", gap: spacing.md },
  close: { alignSelf: "flex-end", padding: spacing.xs },
  center: { textAlign: "center" },
  form: { gap: spacing.md },
  field: { gap: spacing.sm },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 50,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: 16,
    ...noOutline,
  },
  notice: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  switch: { alignItems: "center", paddingVertical: spacing.sm },
});
