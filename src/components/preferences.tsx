import { useNewsPolling } from "@/lib/news";
import { useEffect, useState } from "react";
import { Platform, Switch, View } from "react-native";
import { colors } from "@/constants/theme";
import { useHydrated, useStore } from "@/lib/store";
import { allowAlerts, syncAlerts } from "@/lib/alerts";
import { AppText } from "./app-text";
import { Button } from "./button";
import { Chip } from "./chip";

let scheduling = Promise.resolve();
export function AlertHost() {
  useNewsPolling();
  const ready = useHydrated();
  const dates = useStore((s) => s.alertDates);
  const prefs = useStore((s) => s.preferences);
  useEffect(() => {
    if (!ready) return;
    scheduling = scheduling
      .then(() => syncAlerts(dates, prefs))
      .catch(() => console.warn("Hatırlatıcılar planlanamadı."));
  }, [ready, dates, prefs]);
  return null;
}

export function Preferences() {
  const prefs = useStore((s) => s.preferences);
  const configure = useStore((s) => s.configure);
  const news = useStore((s) => s.news);
  const setNews = useStore((s) => s.setNews);
  const [msg, setMsg] = useState("");
  const enable = async () => {
    try {
      if (await allowAlerts()) {
        await syncAlerts(useStore.getState().alertDates, prefs);
        setMsg("İzin verildi. Takvimde zille seçtiğin gelecek yayınlar planlanır.");
      } else setMsg("Bildirim izni kapalı. Telefon ayarlarından açabilirsin.");
    } catch {
      setMsg("Bildirim planlanamadı. Telefon izinlerini kontrol et.");
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <AppText variant="overline">İzleme tercihleri</AppText>
      {(
        [
          ["spoilers", "İzlemediğim bölümleri gizle"],
          ["episodes", "Bölüm hatırlatıcıları"],
          ["movies", "Vizyon hatırlatıcıları"],
        ] as const
      ).map(
        ([key, label]) =>
          (key === "spoilers" || Platform.OS !== "web") && (
            <View key={key} style={{ flexDirection: "row", alignItems: "center" }}>
              <AppText style={{ flex: 1 }}>{label}</AppText>
              <Switch
                value={prefs[key]}
                onValueChange={(v) => configure({ [key]: v })}
                trackColor={{ true: colors.primary }}
              />
            </View>
          ),
      )}
      <AppText variant="overline">Gelişmeler</AppText>
      <AppText variant="caption">
        Uygulama açıkken kontrol edilir. Platform, oyuncu ve sezon değişimleri ilk kontrolden sonra
        bildirilir.
      </AppText>
      {(
        [
          ["releases", "Listemdeki film platforma geldiğinde"],
          ["actors", "Seçtiğim oyuncunun yeni filmi"],
          ["seasons", "Yeni sezon duyurulduğunda"],
          ["finales", "Sezon finaline geldiğimde"],
          ["suggestions", "Arkadaş önerileri"],
        ] as const
      ).map(([key, label]) => (
        <View key={key} style={{ flexDirection: "row", alignItems: "center" }}>
          <AppText style={{ flex: 1 }}>{label}</AppText>
          <Switch
            value={news[key]}
            onValueChange={(v) => setNews({ [key]: v })}
            trackColor={{ true: colors.primary }}
          />
        </View>
      ))}
      {Platform.OS !== "web" && (
        <>
          <AppText variant="caption">Yayın günü • Yerel saat</AppText>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {[9, 12, 19, 21].map((hour) => (
              <Chip
                key={hour}
                label={hour + ":00"}
                active={hour === prefs.hour}
                onPress={() => configure({ hour })}
              />
            ))}
          </View>
          <Button variant="secondary" label="Telefon bildirimlerini etkinleştir" onPress={enable} />
          {!!msg && <AppText variant="caption">{msg}</AppText>}
        </>
      )}
    </View>
  );
}
