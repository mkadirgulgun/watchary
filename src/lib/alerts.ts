import {
  AndroidImportance,
  setNotificationHandler,
  setNotificationChannelAsync,
  requestPermissionsAsync,
  getPermissionsAsync,
  getAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  scheduleNotificationAsync,
  SchedulableTriggerInputTypes,
} from "expo-notifications";
import { Platform } from "react-native";
import { parseISO } from "./format";
import { State } from "./store";

const prefix = "watchary:";
setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function allowAlerts() {
  if (Platform.OS === "android")
    await setNotificationChannelAsync("calendar", {
      name: "Yayın takvimi",
      importance: AndroidImportance.DEFAULT,
    });
  return (await requestPermissionsAsync()).granted;
}

export async function syncAlerts(dates: State["alertDates"], prefs: State["preferences"]) {
  if (!(await getPermissionsAsync()).granted) return;
  const desired = new Map<string, { date: Date; title: string; body: string }>();
  for (const [id, item] of Object.entries(dates).sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    if (!prefs[item.kind === "episode" ? "episodes" : "movies"]) continue;
    const date = parseISO(item.date);
    if (!Number.isFinite(date.getTime())) continue;
    date.setHours(prefs.hour, 0, 0, 0);
    if (date.getTime() <= Date.now() || desired.size >= 48) continue;
    const body =
      item.kind === "movie"
        ? "Bugün vizyona giriyor."
        : id.endsWith("x1")
          ? "Yeni sezon bugün başlıyor."
          : "Yeni bölüm bugün yayında.";
    desired.set(prefix + id + ":" + date.getTime(), { date, title: item.title, body });
  }
  const existing = await getAllScheduledNotificationsAsync();
  for (const n of existing) {
    if (!n.identifier.startsWith(prefix)) continue;
    if (!desired.delete(n.identifier)) await cancelScheduledNotificationAsync(n.identifier);
  }
  for (const [identifier, { date, title, body }] of desired)
    await scheduleNotificationAsync({
      identifier,
      content: { title, body, sound: "default" },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date, channelId: "calendar" },
    });
}

export async function sendNews(title: string, body: string) {
  if (!(await getPermissionsAsync()).granted) return;
  await scheduleNotificationAsync({ content: { title, body, sound: "default" }, trigger: null });
}
