import { router } from "expo-router";
import { ReactNode } from "react";
import { ScrollView, View, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/constants/theme";
import { AppText } from "./app-text";
export function Page({ title, children }: { title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 14,
          padding: 18,
          width: "100%",
          maxWidth: 800,
          alignSelf: "center",
        }}
      >
        <Pressable
          hitSlop={12}
          accessibilityLabel="Geri"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        >
          <Ionicons name="chevron-back" color={colors.text} size={26} />
        </Pressable>
        <AppText variant="headline" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          gap: 18,
          padding: 18,
          paddingBottom: insets.bottom + 40,
          width: "100%",
          maxWidth: 800,
          alignSelf: "center",
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}
export const flow = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 } as const;
export const panel = {
  padding: 16,
  gap: 12,
  borderRadius: 20,
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
} as const;
