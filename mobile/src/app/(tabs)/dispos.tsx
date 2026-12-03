import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useApi } from "@/lib/useApi";
import type { Availability } from "@/lib/types";
import { whenFilters } from "@/lib/catalog";
import { formatDayLabel } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { categoryEmoji, slotEmoji } from "@/lib/fun";
import { Image } from "expo-image";
import { mediaUri } from "@/lib/config";
import { Body, Button, Chip, Empty, ErrorState, Loading, Sticker, Title } from "@/components/ui";

/** Dispos : les personnes libres bientôt. On les découvre, puis on leur propose un Moment. */
export default function Dispos() {
  const [when, setWhen] = useState<string | null>(null);
  const list = useApi<Availability[]>(`/api/availabilities${when ? `?when=${when}` : ""}`);
  const mine = useApi<Availability[]>("/api/availabilities?mine=1");

  useFocusEffect(
    useCallback(() => {
      void mine.reload();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(a) => a.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, gap: 14 }}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => { void list.refresh(); void mine.reload(); }} tintColor={colors.coral} />}
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 4 }}>
            <Title eyebrow="Qui est libre">Dispos</Title>
            <Button label="Je suis dispo" onPress={() => router.push("/dispo-nouvelle")} />
            {mine.data && mine.data.length > 0 ? (
              <View style={{ gap: 10 }}>
                <Sticker tone="lilac">Mes dispos</Sticker>
                {mine.data.map((a) => (
                  <MineRow key={a.id} a={a} />
                ))}
              </View>
            ) : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {whenFilters.map((f) => (
                <Chip key={f.id} label={f.label} active={when === f.id} onPress={() => setWhen(when === f.id ? null : f.id)} />
              ))}
            </ScrollView>
          </View>
        }
        renderItem={({ item, index }) => <Polaroid a={item} tilt={[-1.5, 1.5, 0][index % 3]} />}
        ListEmptyComponent={
          list.loading ? <Loading /> : list.error ? <ErrorState text={list.error} onRetry={list.reload} /> : <Empty emoji="🌙" title="Personne n'est dispo ici" text="Dis que tu es libre : on te verra ici." />
        }
      />
    </SafeAreaView>
  );
}

/** Un polaroid par personne : la photo en grand, le jour en autocollant, ses envies en emoji. */
function Polaroid({ a, tilt }: { a: Availability; tilt: number }) {
  const first = a.person.name.split(" ")[0];
  const src = mediaUri(a.person.photoUrl);
  return (
    <View style={[st.pola, { transform: [{ rotate: `${tilt}deg` }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Voir le profil de ${first}`} onPress={() => router.push(`/u/${a.person.username}`)}>
        <View style={st.photo}>
          {src ? <Image source={{ uri: src }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Text style={st.initial}>{first[0]}</Text>}
          <View style={st.day}>
            <Text style={st.dayText}>{slotEmoji[a.slot] ?? "🕒"} {formatDayLabel(a.date)}</Text>
          </View>
        </View>
      </Pressable>
      <Text numberOfLines={1} style={st.first}>{first}</Text>
      <Text numberOfLines={1} style={st.meta}>{a.startTime}–{a.endTime} · {a.area || a.city}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, marginTop: 4 }}>
        <Text style={{ fontSize: a.categories.length ? 17 : 11, color: colors.paperMuted, fontFamily: fonts.bold }} accessibilityLabel={a.categories.length ? undefined : "Ouvert à tout"}>
          {a.categories.length ? a.categories.slice(0, 3).map((c) => categoryEmoji[c] ?? "✨").join("") : "Ouvert à tout"}
        </Text>
        {!a.isMine ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Proposer un Moment à ${first}`} onPress={() => router.push(`/creer?dispo=${a.id}`)} style={({ pressed }) => [st.invite, pressed && { transform: [{ scale: 0.95 }] }]}>
            <Text style={st.inviteText}>+ Inviter</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function MineRow({ a }: { a: Availability }) {
  return (
    <View style={st.mine}>
      <Text style={{ fontSize: 24 }}>{slotEmoji[a.slot] ?? "🕒"}</Text>
      <View style={{ flex: 1 }}>
        <Text style={st.mineT}>{formatDayLabel(a.date)} · {a.startTime}–{a.endTime}</Text>
        <Body muted style={{ fontSize: 13 }} numberOfLines={1}>
          {a.area ? `${a.area}, ` : ""}{a.city}{a.categories.length ? ` · ${a.categories.map((c) => categoryEmoji[c] ?? "✨").join("")}` : ""}
        </Body>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  pola: { flex: 1, maxWidth: "48.5%", backgroundColor: colors.paper, borderRadius: 20, padding: 7, paddingBottom: 10 },
  photo: { aspectRatio: 4 / 5, borderRadius: 15, overflow: "hidden", backgroundColor: colors.paper2, alignItems: "center", justifyContent: "center" },
  initial: { color: colors.paperMuted, fontFamily: fonts.display, fontSize: 44 },
  day: { position: "absolute", left: 7, top: 7, backgroundColor: colors.lilac, borderRadius: 9, paddingHorizontal: 7, paddingVertical: 3, transform: [{ rotate: "-3deg" }] },
  dayText: { color: colors.night, fontFamily: fonts.bold, fontSize: 11.5 },
  first: { color: colors.night, fontFamily: fonts.display, fontSize: 18, marginTop: 8, paddingHorizontal: 3 },
  meta: { color: colors.paperMuted, fontFamily: fonts.semibold, fontSize: 12, paddingHorizontal: 3 },
  invite: { backgroundColor: colors.primary, borderRadius: 11, paddingHorizontal: 9, paddingVertical: 7 },
  inviteText: { color: colors.cream, fontFamily: fonts.bold, fontSize: 12.5 },
  mine: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 18, padding: 12 },
  mineT: { color: colors.ink, fontFamily: fonts.bold, fontSize: 15 },
});
