import { useState } from "react";
import { Switch, View } from "react-native";
import { useAuth } from "@/lib/auth-store";
import { supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { panel } from "./page";
import { AppText } from "./app-text";
import { Button } from "./button";

export function Privacy() {
  const id = useAuth((s) => s.session?.user.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const state = useAsync(async () => {
    if (!id) return null;
    const { data } = await supabase
      .from("profiles")
      .select("is_private")
      .eq("id", id)
      .single()
      .throwOnError();
    const blocks = await supabase.from("blocks").select("target,handle").eq("owner", id).throwOnError();
    return { hidden: !!data.is_private, blocks: blocks.data };
  }, [id]);
  if (!id) return null;
  const change = async (job: PromiseLike<{ error: unknown }>) => {
    setBusy(true);
    setError("");
    try {
      const { error } = await job;
      if (error) throw error;
      state.reload();
    } catch {
      setError("Değişiklik kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={panel}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <AppText variant="title" style={{ flex: 1 }}>
          Gizli profil
        </AppText>
        {state.data && (
          <Switch
            disabled={busy || state.loading}
            value={state.data.hidden}
            onValueChange={(is_private) =>
              change(supabase.from("profiles").update({ is_private }).eq("id", id))
            }
          />
        )}
      </View>
      <AppText variant="caption">
        Açıkken profilin, incelemelerin ve etkinliklerin başkalarına görünmez. Ortak listeler de
        duraklar.
      </AppText>
      {state.data?.blocks.map((b) => (
        <Button
          key={b.target}
          disabled={busy}
          label={"@" + b.handle + " • Engeli kaldır"}
          size="sm"
          variant="secondary"
          onPress={() => change(supabase.from("blocks").delete().eq("owner", id).eq("target", b.target))}
        />
      ))}
      {!!error && <AppText>{error}</AppText>}
      {!!state.error && (
        <Button variant="secondary" label="Gizlilik ayarlarını yeniden yükle" onPress={state.reload} />
      )}
    </View>
  );
}
