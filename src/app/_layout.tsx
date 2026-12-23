import { AlertHost } from "@/components/preferences";
import { Button } from "@/components/button";
import { AppText } from "@/components/app-text";
import { useCloudSync, acceptGuest, cancelGuest } from "@/lib/sync";
import { Inter_400Regular, Inter_500Medium } from "@expo-google-fonts/inter";
import {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { useFonts } from "expo-font";
import { Stack as NativeStack } from "expo-router";
import { Stack as JsStack } from "expo-router/js-stack";
import { StatusBar } from "expo-status-bar";
import { Platform, View } from "react-native";

import { EpisodeSheetHost } from "@/components/episode-sheet";
import { colors } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useHydrated, useStore } from "@/lib/store";
import { useNotificationPolling } from "@/lib/notifications";

// Web'de varsayılan yığın sayfa geçişi çizmez; JavaScript tabanlı yığın web'de de animasyonlu.
// Telefonda işletim sisteminin kendi (native) geçişi kullanılır.
const Stack = (Platform.OS === "web" ? JsStack : NativeStack) as typeof NativeStack;

const MODAL = { presentation: "modal", animation: "slide_from_bottom" } as const;

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  const hydrated = useHydrated();
  const owner = useStore((s) => s.ownerId);
  const onboarded = useStore((s) => s.onboarded);
  const session = useAuth((s) => s.session);
  const authReady = useAuth((s) => s.ready);
  const synced = useAuth((s) => s.synced);
  const connection = useAuth((s) => s.connection);
  useCloudSync();
  useNotificationPolling();

  const signedIn = !!session;
  // Giriş yapıldıysa, buluttaki veri gelene kadar bekle (yoksa onboarding bir an görünür).
  if (signedIn && (connection === "merge" || connection === "other")) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: 28,
          gap: 20,
          backgroundColor: colors.background,
        }}
      >
        <AppText variant="headline">
          {connection === "merge" ? "Günlüğünü hesabına taşı" : "Farklı bir hesap kayıtlı"}
        </AppText>
        <AppText variant="body">
          {connection === "merge"
            ? "Bu cihazdaki izleme geçmişin ve listelerin hesabına eklenir. Mevcut hesap profilin korunur. Misafir incelemelerin yalnızca sana görünür."
            : "Cihazdaki kayıtları korumak için önce asıl hesabınla giriş yapıp senkronizasyonu tamamla."}
        </AppText>
        {connection === "merge" && <Button label="Kayıtları birleştir" onPress={acceptGuest} />}
        <Button label="Girişten vazgeç" variant="secondary" onPress={cancelGuest} />
      </View>
    );
  }
  if (!fontsLoaded || !hydrated || !authReady || (signedIn && !synced)) {
    return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  }

  const locked = !!owner && !signedIn;
  return (
    <>
      {!locked && <AlertHost />}
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: "slide_from_right",
          contentStyle: { backgroundColor: colors.background },
          // JavaScript yığınında arka plan rengi cardStyle ile verilir
          ...(Platform.OS === "web" ? { cardStyle: { backgroundColor: colors.background } } : {}),
        }}
      >
        {/* Giriş şimdilik isteğe bağlı: uygulama girişsiz açılır, giriş Ayarlar'dan yapılır. */}
        <Stack.Protected guard={!locked && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!locked && onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="media/[type]/[id]" />
          <Stack.Screen name="person/[id]" />
          <Stack.Screen name="user/[handle]" />
          <Stack.Screen name="people/[handle]" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="post/[id]" />
          <Stack.Screen name="search" />
          <Stack.Screen name="wrapped" />
          <Stack.Screen name="tonight" />
          <Stack.Screen name="profile" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="list/[id]" />
          <Stack.Screen name="review/[type]/[id]" options={MODAL} />
          <Stack.Screen name="profile-edit" options={MODAL} />
          <Stack.Screen name="import" options={MODAL} />
        </Stack.Protected>
        <Stack.Protected guard={locked || (onboarded && !signedIn)}>
          <Stack.Screen name="auth" options={MODAL} />
        </Stack.Protected>
      </Stack>
      {!locked && onboarded && <EpisodeSheetHost />}
    </>
  );
}
