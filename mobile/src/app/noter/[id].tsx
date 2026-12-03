import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useApi } from "@/lib/useApi";
import { api, errorText } from "@/lib/api";
import type { RateTarget } from "@/lib/types";
import { positiveTags } from "@/lib/catalog";
import { colors, fonts } from "@/lib/theme";
import { Avatar, Body, Button, Card, Chip, Empty, ErrorState, Loading } from "@/components/ui";

type Entry = { stars: number; tags: string[]; noShow: boolean };

/** Notes privées après un Moment : des étoiles et des qualités. Seules les qualités positives s'affichent sur les profils. */
export default function Rate() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<{ open: boolean; targets: RateTarget[] }>(`/api/moments/${id}/ratings`);
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (loading) return <Loading />;
  if (!data) return <ErrorState text={error ?? "Impossible de charger."} onRetry={reload} />;
  const targets = data.targets.filter((t) => !t.alreadyRated);
  if (!data.open || targets.length === 0) return <Empty title="Rien à noter" text="Tu as déjà tout noté pour ce Moment." />;

  const get = (uid: string): Entry => entries[uid] ?? { stars: 0, tags: [], noShow: false };
  const put = (uid: string, e: Partial<Entry>) => setEntries((x) => ({ ...x, [uid]: { ...get(uid), ...e } }));
  const ready = targets.some((t) => get(t.id).stars > 0 || get(t.id).noShow);

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const ratings = targets
        .map((t) => ({ userId: t.id, ...get(t.id) }))
        .filter((r) => r.stars > 0 || r.noShow)
        .map((r) => (r.noShow ? { userId: r.userId, noShow: true } : { userId: r.userId, stars: r.stars, tags: r.tags }));
      await api(`/api/moments/${id}/ratings`, { body: { ratings } });
      router.back();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Body muted>Tes notes sont privées et définitives. Seules les qualités positives apparaissent sur les profils, jamais qui les a données.</Body>
      {targets.map((t) => {
        const e = get(t.id);
        return (
          <Card key={t.id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar uri={t.photoUrl} name={t.name} size={40} />
              <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: 16, flex: 1 }}>
                {t.name}
                {t.isHost ? " · hôte" : ""}
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} étoile${n > 1 ? "s" : ""}`} onPress={() => put(t.id, { stars: n, noShow: false })} hitSlop={6}>
                  <Text style={{ fontSize: 30, color: n <= e.stars ? colors.warn : colors.surface2 }}>★</Text>
                </Pressable>
              ))}
            </View>
            {e.stars > 0 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {positiveTags
                  .filter((g) => !("hostOnly" in g) || t.isHost)
                  .map((g) => (
                    <Chip key={g.id} label={`${g.icon} ${g.label}`} active={e.tags.includes(g.id)} onPress={() => put(t.id, { tags: e.tags.includes(g.id) ? e.tags.filter((x) => x !== g.id) : [...e.tags, g.id] })} />
                  ))}
              </View>
            ) : null}
            <Chip label="Pas venu(e)" active={e.noShow} onPress={() => put(t.id, { noShow: !e.noShow, stars: 0, tags: [] })} />
          </Card>
        );
      })}
      {err ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{err}</Text> : null}
      <Button label="Envoyer mes notes" onPress={submit} loading={busy} disabled={!ready} />
    </ScrollView>
  );
}
