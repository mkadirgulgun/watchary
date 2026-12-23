import { useState } from "react";
import { ScrollView, View } from "react-native";
import { AppText } from "@/components/app-text";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { MediaRow } from "@/components/media-row";
import { flow, Page, panel } from "@/components/page";
import { useStore } from "@/lib/store";
import { suggest } from "@/lib/picks";
import { openMedia } from "@/lib/nav";
import { discover, GENRES, subscriptions } from "@/lib/tmdb";
import { MediaType } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { ErrorState, Loading } from "@/components/states";

export default function Tonight() {
  const [type, setType] = useState<MediaType>("movie");
  const [minutes, setMinutes] = useState(0);
  const [mood, setMood] = useState("");
  const [genre, setGenre] = useState(0);
  const [min, setMin] = useState(0);
  const platforms = useStore((s) => s.preferences.platforms);
  const configure = useStore((s) => s.configure);
  const entries = useStore((s) => s.entries);
  const episodes = useStore((s) => s.episodes);
  const providers = useAsync(() => subscriptions(type), [type]);
  const filters = { type, minutes, mood, genre, min, platforms };
  const result = useAsync(() => discover(filters), [filters]);
  const picks = suggest(result.data ?? [], entries, episodes);
  const movie = type === "movie";
  const genres = movie
    ? [28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53, 37]
    : [10759, 16, 35, 80, 99, 18, 10751, 9648, 10765, 10764, 37];
  return (
    <Page title="Bu akşam ne izlesem?">
      <View style={flow}>
        {(["movie", "tv"] as const).map((t) => (
          <Chip
            key={t}
            active={t === type}
            label={t === "movie" ? "Film" : "Dizi"}
            onPress={() => {
              setType(t);
              setGenre(0);
              setMood("");
              setMinutes(0);
            }}
          />
        ))}
      </View>
      <View style={panel}>
        <AppText variant="title">Nasıl hissediyorsun?</AppText>
        <View style={flow}>
          {[
            ["Güleyim", "35"],
            ["Heyecan arıyorum", movie ? "28|53" : "10759|80"],
            ["Duygulanayım", "18"],
            ["Merak ediyorum", "9648|99"],
          ].map(([label, id]) => (
            <Chip
              key={id}
              label={label}
              active={mood === id}
              onPress={() => {
                setMood(mood === id ? "" : id);
                setGenre(0);
              }}
            />
          ))}
        </View>
        <AppText variant="caption">Ya da bir tür seç</AppText>
        <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
          {genres.map((id) => (
            <Chip
              key={id}
              label={GENRES[id]}
              active={genre === id}
              onPress={() => {
                setMood("");
                setGenre(genre === id ? 0 : id);
              }}
            />
          ))}
        </ScrollView>
        <AppText variant="title">{movie ? "En fazla" : "Bölüm başına en fazla"}</AppText>
        <View style={flow}>
          {(movie ? [0, 90, 120, 150] : [0, 25, 45, 60]).map((n) => (
            <Chip
              key={n}
              label={n ? n + " dk" : "Sınırsız"}
              active={minutes === n}
              onPress={() => setMinutes(n)}
            />
          ))}
        </View>
        <AppText variant="title">En düşük puan</AppText>
        <View style={flow}>
          {[0, 3, 3.5, 4].map((n) => (
            <Chip key={n} label={n ? n + " ★" : "Tümü"} active={min === n} onPress={() => setMin(n)} />
          ))}
        </View>
        <AppText variant="title">Platformlarım • Türkiye</AppText>
        <AppText variant="caption">
          Seçimlerin kaydedilir. Yayın bilgileri JustWatch tarafından sağlanır.
        </AppText>
        <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
          <Chip label="Tümü" active={!platforms.length} onPress={() => configure({ platforms: [] })} />
          {providers.data?.map((p) => (
            <Chip
              key={p.id}
              label={p.name}
              active={platforms.includes(p.id)}
              onPress={() =>
                configure({
                  platforms: platforms.includes(p.id)
                    ? platforms.filter((id) => id !== p.id)
                    : [...platforms, p.id],
                })
              }
            />
          ))}
        </ScrollView>
        {providers.error && (
          <Button label="Platformları yeniden yükle" variant="ghost" onPress={providers.reload} />
        )}
      </View>
      {result.loading ? (
        <Loading />
      ) : result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : picks.length ? (
        <>
          <Button
            label="Rastgele seç"
            icon="shuffle"
            onPress={() => {
              const p = picks[Math.floor(Math.random() * picks.length)];
              openMedia(p.type, p.id);
            }}
          />
          <MediaRow title="Sana uygun seçimler" items={picks} />
        </>
      ) : (
        <AppText>Bu seçimlerle izlenmemiş bir yapım bulamadık. Bir filtreyi kaldırmayı dene.</AppText>
      )}
    </Page>
  );
}
