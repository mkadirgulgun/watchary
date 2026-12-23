import { ComponentRef, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { colors } from "@/constants/theme";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { Page, flow, panel } from "@/components/page";
import { ProgressBar } from "@/components/progress-bar";
import { useStore } from "@/lib/store";
import { credits, wrap } from "@/lib/wrapped";
import { addDays, formatDuration, formatShortDate, toISODate, todayISO } from "@/lib/format";
import { getDetails } from "@/lib/tmdb";
import { shareCard } from "@/lib/share-card";
import { useAsync } from "@/lib/use-async";

const months = "Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara".split(" ");
export default function Wrapped() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState<number>();
  const [profileCard, setProfileCard] = useState(false);
  const [msg, setMsg] = useState("");
  const card = useRef<ComponentRef<typeof View>>(null);
  const entries = useStore((s) => s.entries);
  const episodes = useStore((s) => s.episodes);
  const durations = useStore((s) => s.durations);
  const episodeNotes = useStore((s) => s.episodeNotes);
  const prefs = useStore((s) => s.preferences);
  const profile = useStore((s) => s.profile);
  const configure = useStore((s) => s.configure);
  const [now, last, annual] = useMemo(() => {
    const data = { entries, episodes, durations, episodeNotes };
    return [wrap(data, year, month), wrap(data, year - 1, month), wrap(data, year)];
  }, [entries, episodes, durations, episodeNotes, year, month]);
  const [scan, setScan] = useState(false);
  const people = useAsync(async () => {
    if (!scan) return null;
    const found: Record<string, Awaited<ReturnType<typeof getDetails>>> = {};
    const keys = [...new Set(now.keys)];
    for (let i = 0; i < keys.length; i += 4)
      await Promise.all(
        keys.slice(i, i + 4).map(async (key) => {
          const ref = entries[key].ref;
          try {
            found[key] = await getDetails(ref.type, ref.id);
          } catch {
            /* Kısmi sonuç */
          }
        }),
      );
    return { ...credits(now.keys, found), count: Object.keys(found).length, total: keys.length };
  }, [scan, year, month, now.keys]);
  const lines = profileCard
    ? [
        "@" + profile.handle,
        profile.name,
        "Favori filmlerim",
        ...prefs.pins.map((k) => entries[k]?.ref.title ?? "").filter(Boolean),
      ]
    : [
        (month === undefined ? "" : months[month] + " ") + year + " • Özetim",
        (now.estimated ? "≈ " : "") + formatDuration(now.minutes),
        now.movies + " film • " + now.episodes + " bölüm",
        Object.keys(now.days).length + " gün izledim",
        now.genre && "Favori türüm • " + now.genre,
        now.mood && "En sık tepkim • " + now.mood,
        now.best && now.peak + " ★  " + now.best,
      ].filter((s): s is string => !!s);
  const share = async () => {
    try {
      await shareCard(card, lines);
      setMsg("");
    } catch {
      setMsg("Kart paylaşılamadı. Tekrar dene.");
    }
  };
  const goal = prefs.goal;
  const until = year === new Date().getFullYear() ? todayISO() : year + "-12-31";
  const first = toISODate(new Date(year, 0, 1));
  const days = Array.from({ length: 366 }, (_, i) => addDays(first, i)).filter((d) => d <= until);
  const badges = [
    annual.minutes >= 60 ? "İlk saat" : "",
    annual.movies >= goal ? "Hedef tamam" : "",
    annual.episodes >= 50 ? "50 bölüm" : "",
    Object.keys(annual.days).length >= 30 ? "30 gün izledin" : "",
  ].filter(Boolean);
  return (
    <Page title="Watchary Wrapped">
      <View style={flow}>
        <Button
          variant="secondary"
          size="sm"
          label="‹"
          disabled={year <= 1900}
          onPress={() => setYear(year - 1)}
        />
        <AppText variant="headline">{year}</AppText>
        <Button
          variant="secondary"
          size="sm"
          label="›"
          disabled={year >= new Date().getFullYear()}
          onPress={() => setYear(year + 1)}
        />
        <Chip label="Tüm yıl" active={month === undefined} onPress={() => setMonth(undefined)} />
      </View>
      <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
        {months.map((m, i) => (
          <Chip key={m} label={m} active={month === i} onPress={() => setMonth(i)} />
        ))}
      </ScrollView>
      <View style={flow}>
        <Chip label="Özet kartı" active={!profileCard} onPress={() => setProfileCard(false)} />
        <Chip label="Profil kartı" active={profileCard} onPress={() => setProfileCard(true)} />
      </View>
      <View
        ref={card}
        collapsable={false}
        style={{
          alignSelf: "center",
          width: "100%",
          maxWidth: 335,
          aspectRatio: 9 / 16,
          borderRadius: 24,
          overflow: "hidden",
          backgroundColor: colors.background,
        }}
      >
        <LinearGradient
          colors={["#422514", "#141521", "#090A0F"]}
          style={{ flex: 1, padding: 24, justifyContent: "space-between" }}
        >
          <AppText variant="title" color={colors.primaryLight}>
            W WATCHARY
          </AppText>
          {lines.map((line, i) => (
            <AppText
              key={i}
              numberOfLines={2}
              adjustsFontSizeToFit
              variant={i < 2 ? "display" : "title"}
              color={i === 1 ? colors.primaryLight : colors.text}
            >
              {line}
            </AppText>
          ))}
          <AppText
            variant="overline"
            style={{ borderTopWidth: 2, borderColor: colors.primary, paddingTop: 12 }}
          >
            Film / Dizi / Günlük
          </AppText>
        </LinearGradient>
      </View>
      <Button label="Kartı paylaş veya indir" icon="share-outline" onPress={share} />
      {!!msg && <AppText>{msg}</AppText>}
      <View style={panel}>
        <AppText variant="title">Geçen yıl aynı dönemde</AppText>
        <AppText>
          {last.movies} film • {last.episodes} bölüm • {formatDuration(last.minutes)}
        </AppText>
        {now.estimated && (
          <AppText variant="caption">
            Eksik süreler için film başına 110, bölüm başına 45 dakika tahmin edildi.
          </AppText>
        )}
        {!!now.actor && <AppText>Favori oyuncun • {now.actor}</AppText>}
        {!!now.busiest && <AppText>En çok bölüm izlediğin gün • {formatShortDate(now.busiest)}</AppText>}
        {!!now.keys.length && (
          <Button
            variant="secondary"
            label={people.loading ? "Hesaplanıyor…" : "Oyuncu ve yönetmenleri hesapla"}
            disabled={people.loading}
            onPress={() => {
              setScan(true);
              people.reload();
            }}
          />
        )}
        {scan && people.data && !people.loading && (
          <AppText>
            En çok izlenen oyuncu • {people.data.actor ?? "—"}
            {"\n"}Yönetmen • {people.data.director ?? "—"}
            {"\n"}
            {people.data.count}/{people.data.total} yapımın kadrosundan
          </AppText>
        )}
      </View>
      <View style={panel}>
        <AppText variant="title">{year} • Aylara göre izleme sayısı</AppText>
        <View style={{ flexDirection: "row", alignItems: "flex-end", height: 138, gap: 3 }}>
          {annual.months.map((n, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <AppText variant="caption" style={{ fontSize: 10 }}>
                {n || ""}
              </AppText>
              <View
                style={{
                  height: Math.max(3, (90 * n) / Math.max(1, ...annual.months)),
                  width: "80%",
                  borderRadius: 4,
                  backgroundColor: n ? colors.primary : colors.border,
                }}
              />
              <AppText variant="caption" style={{ fontSize: 10 }}>
                {i + 1}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="title">İzleme günleri</AppText>
        <ScrollView horizontal>
          <View style={{ height: 96, flexWrap: "wrap", gap: 3 }}>
            {days.map((d) => (
              <View
                key={d}
                accessibilityLabel={d + " • " + (annual.days[d] ?? 0)}
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: 3,
                  backgroundColor: annual.days[d] ? colors.primary : colors.surfaceHigh,
                  opacity: annual.days[d] ? Math.min(1, 0.35 + annual.days[d] * 0.2) : 1,
                }}
              />
            ))}
          </View>
        </ScrollView>
        <AppText variant="caption">
          Ocak ayından itibaren her kare bir gün. Parlaklık izleme sayısıyla artar.
        </AppText>
      </View>
      <View style={panel}>
        <AppText variant="title">
          Yıllık film hedefi • {annual.movies}/{goal}
        </AppText>
        <ProgressBar progress={Math.min(1, annual.movies / goal)} />
        <View style={flow}>
          {[12, 24, 52, 100, 200].map((n) => (
            <Chip key={n} label={String(n)} active={goal === n} onPress={() => configure({ goal: n })} />
          ))}
        </View>
        <AppText variant="title">Rozetlerin</AppText>
        <AppText color={colors.primaryLight}>
          {badges.join("  •  ") || "İlk rozetin için bir saat izle."}
        </AppText>
      </View>
    </Page>
  );
}
