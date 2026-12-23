import { ComponentRef, RefObject } from "react";
import { View } from "react-native";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
export async function shareCard(view: RefObject<ComponentRef<typeof View> | null>, _lines: string[]) {
  if (!view.current || !(await Sharing.isAvailableAsync())) throw new Error("Paylaşım kullanılamıyor");
  const path = await captureRef(view, { format: "png", width: 1080, height: 1920, result: "tmpfile" });
  await Sharing.shareAsync(path, { mimeType: "image/png" });
}
