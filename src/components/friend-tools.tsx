import { useState } from "react";
import { Pressable, View, TextInput, ScrollView } from "react-native";
import { colors } from "@/constants/theme";
import { useAsync } from "@/lib/use-async";
import { supabase } from "@/lib/supabase";
import { compatibility } from "@/lib/compatibility";
import { useStore, Review } from "@/lib/store";
import { openMedia } from "@/lib/nav";
import { router } from "expo-router";
import { AppText } from "./app-text";
import { Button } from "./button";
import { Chip } from "./chip";
import { panel, flow } from "./page";

type PickRow = {
  id: string;
  owner: string;
  media_key: string;
  title: string;
  pair_votes: { voter: string }[];
};
export function FriendTools({
  me,
  peer,
  reviews,
  following,
  handle,
}: {
  handle: string;
  me: string;
  peer: string;
  reviews: Review[];
  following: boolean;
}) {
  const entries = useStore((s) => s.entries);
  const match = compatibility(entries, reviews);
  const [msg, setMsg] = useState("");
  const [mode, setMode] = useState("");
  const [report, setReport] = useState("");
  const [busy, setBusy] = useState(false);
  const result = useAsync(async () => {
    if (!following) return null;
    const friend = await supabase.rpc("friends", { peer }).throwOnError();
    if (!friend.data) return null;
    const { data } = await supabase
      .from("pair_picks")
      .select("id,owner,media_key,title,pair_votes(voter)")
      .or("owner.eq." + peer + ",peer.eq." + peer)
      .order("created_at", { ascending: false })
      .throwOnError();
    return (data as PickRow[]).sort((a, b) => b.pair_votes.length - a.pair_votes.length);
  }, [me, peer, following]);
  const send = async (
    job: PromiseLike<{ error: { code?: string } | null }>,
    success = "",
    back = false,
  ) => {
    setBusy(true);
    setMsg("");
    try {
      const { error } = await job;
      if (error)
        setMsg(
          error.code === "23505"
            ? "Bu kayıt zaten var."
            : "İşlem tamamlanamadı. Bağlantını ve sunucu kurulumunu kontrol et.",
        );
      else {
        setMsg(success);
        setMode("");
        if (back) router.replace("/");
        else result.reload();
      }
    } catch {
      setMsg("İşlem tamamlanamadı.");
    } finally {
      setBusy(false);
    }
  };
  const choices = Object.values(entries).filter(
    (e) => e.watchlist && !result.data?.some((r) => r.media_key === e.ref.key),
  );
  return (
    <View style={panel}>
      <AppText variant="title">Zevk uyumu {match.score === null ? "" : "• %" + match.score}</AppText>
      <AppText>
        {match.films} ortak film • {match.shows} dizi • {match.favorites} favori
      </AppText>
      <AppText variant="caption">
        Son 50 görünür inceleme içinde {match.ratings} ortak puan karşılaştırıldı. Bölüm puanları hariç.
      </AppText>
      <View style={flow}>
        <AppText variant="title">Ortak izleme listesi</AppText>
        <Button size="sm" variant="ghost" icon="refresh" label="Yenile" onPress={result.reload} />
      </View>
      {result.error ? (
        <AppText variant="caption">Liste yüklenemedi.</AppText>
      ) : !result.data ? (
        <AppText variant="caption">
          {result.loading ? "Kontrol ediliyor…" : "Liste ve oylama karşılıklı takipte açılır."}
        </AppText>
      ) : (
        <>
          <AppText variant="caption">
            İkinizin görebileceği listeye kendi izleme listenden öneri ekle.
          </AppText>
          <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
            {choices.map(({ ref: r }) => (
              <Chip
                key={r.key}
                label={"+ " + r.title}
                onPress={() => {
                  if (!busy)
                    void send(
                      supabase
                        .from("pair_picks")
                        .insert({ owner: me, peer, media_key: r.key, title: r.title }),
                    );
                }}
              />
            ))}
          </ScrollView>
          {!choices.length && (
            <AppText variant="caption">Yeni bir öneri için izleme listene bir yapım ekle.</AppText>
          )}
          {result.data.map((p) => {
            const voted = p.pair_votes.some((v) => v.voter === me);
            const [kind, id] = p.media_key.split(":");
            return (
              <View key={p.id} style={flow}>
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => openMedia(kind === "movie" ? "movie" : "tv", Number(id))}
                >
                  <AppText variant="label">{p.title}</AppText>
                </Pressable>
                <Button
                  size="sm"
                  label={p.pair_votes.length + " oy"}
                  icon={voted ? "heart" : "heart-outline"}
                  disabled={busy}
                  variant="secondary"
                  active={voted}
                  onPress={() =>
                    send(
                      voted
                        ? supabase.from("pair_votes").delete().eq("pick", p.id).eq("voter", me)
                        : supabase.from("pair_votes").insert({ pick: p.id, voter: me }),
                    )
                  }
                />
                {p.owner === me && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="close"
                    disabled={busy}
                    onPress={() => send(supabase.from("pair_picks").delete().eq("id", p.id))}
                  />
                )}
              </View>
            );
          })}
        </>
      )}
      <View style={flow}>
        <Chip label="Şikâyet et" onPress={() => setMode(mode === "report" ? "" : "report")} />
        <Chip label="Engelle" onPress={() => setMode(mode === "block" ? "" : "block")} />
      </View>
      {mode === "report" && (
        <>
          <TextInput
            placeholder="Şikâyet nedeni"
            placeholderTextColor={colors.textSecondary}
            style={{ color: colors.text, padding: 12 }}
            maxLength={500}
            value={report}
            onChangeText={setReport}
          />
          <Button
            label="Şikâyeti gönder"
            disabled={busy || report.trim().length < 3}
            onPress={() =>
              send(
                supabase.from("reports").insert({ owner: me, target: peer, reason: report.trim() }),
                "Şikâyetin kaydedildi.",
              )
            }
          />
        </>
      )}
      {mode === "block" && (
        <Button
          disabled={busy}
          label="Karşılıklı görünürlüğü kapat"
          onPress={() =>
            send(supabase.from("blocks").insert({ owner: me, target: peer, handle }), "", true)
          }
        />
      )}
      {!!msg && <AppText variant="caption">{msg}</AppText>}
    </View>
  );
}
