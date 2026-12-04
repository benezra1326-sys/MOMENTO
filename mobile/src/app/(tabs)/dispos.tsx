import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useApi } from "@/lib/useApi";
import type { Availability } from "@/lib/types";
import { categoryLabel, slots, whenFilters } from "@/lib/catalog";
import { formatDayLabel } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { Picto } from "@/components/Picto";
import { Avatar, Body, Button, Chip, Empty, ErrorState, Loading, Sticker, Title } from "@/components/ui";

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
        renderItem={({ item, index }) => <DispoTicket a={item} tilt={[-0.6, 0.6, 0][index % 3]} />}
        ListEmptyComponent={
          list.loading ? <Loading /> : list.error ? <ErrorState text={list.error} onRetry={list.reload} /> : <Empty picto="evening" title="Personne n'est dispo ici" text="Dis que tu es libre : on te verra ici." />
        }
      />
    </SafeAreaView>
  );
}

/**
 * La dispo d'abord (quand, envie de quoi, où), la personne ensuite, en petit sur le talon du ticket.
 * 2026-12-04 : les polaroïds montraient trop les profils (effet appli de rencontre).
 */
function DispoTicket({ a, tilt }: { a: Availability; tilt: number }) {
  const first = a.person.name.split(" ")[0];
  const day = formatDayLabel(a.date);
  const band = day === "Aujourd'hui" ? colors.coral : day === "Demain" ? colors.lilac : colors.paper2;
  const slot = slots.find((x) => x.id === a.slot)?.label ?? "Toute la journée";
  return (
    <View style={st.ticket}>
      <View style={{ backgroundColor: band, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Picto name={a.slot} size={18} color={colors.night} /><Text style={st.when}>{day.charAt(0).toUpperCase() + day.slice(1)} · {slot}</Text></View>
        <Text style={st.time}>{a.startTime}<Text style={{ opacity: 0.5 }}>–</Text>{a.endTime}</Text>
      </View>
      <View style={{ padding: 16, paddingTop: 14, gap: 10 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {(a.categories.length ? a.categories.slice(0, 4) : [null]).map((c) => (
            <View key={c ?? "all"} style={[st.envie, { flexDirection: "row", alignItems: "center", gap: 5 }]}>
              <Picto name={c ?? "date"} size={16} color={colors.night} />
              <Text style={st.envieText}>{c ? categoryLabel(c) : "Ouvert à tout"}</Text>
            </View>
          ))}
        </View>
        <Text style={st.place} numberOfLines={1}>{[a.area, a.city].filter(Boolean).join(", ")}</Text>
        {a.note ? <Text style={st.note} numberOfLines={2}>« {a.note} »</Text> : null}
      </View>
      <View style={st.stub}>
        <View style={[st.notch, { left: -9 }]} />
        <View style={[st.notch, { right: -9 }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Voir le profil de ${first}`} onPress={() => router.push(`/u/${a.person.username}`)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Avatar uri={a.person.photoUrl} name={a.person.name} size={28} />
          <Text style={st.first} numberOfLines={1}>{first}</Text>
        </Pressable>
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
      <Picto name={a.slot} size={28} />
      <View style={{ flex: 1 }}>
        <Text style={st.mineT}>{formatDayLabel(a.date)} · {a.startTime}–{a.endTime}</Text>
        <Body muted style={{ fontSize: 13 }} numberOfLines={1}>
          {a.area ? `${a.area}, ` : ""}{a.city}{a.categories.length ? ` · ${a.categories.map((c) => categoryLabel(c)).join(", ")}` : ""}
        </Body>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  ticket: { backgroundColor: colors.paper, borderRadius: 22, overflow: "hidden" },
  when: { color: colors.night, fontFamily: fonts.bold, fontSize: 13 },
  time: { color: colors.night, fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  envie: { backgroundColor: colors.paper2, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5 },
  envieText: { color: colors.night, fontFamily: fonts.bold, fontSize: 13 },
  place: { color: colors.paperMuted, fontFamily: fonts.semibold, fontSize: 13.5 },
  note: { color: colors.night, fontFamily: fonts.displayBold, fontSize: 16, lineHeight: 21 },
  stub: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 2, borderStyle: "dashed", borderColor: colors.paperLine, marginHorizontal: 0 },
  notch: { position: "absolute", top: -10, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.bg },
  first: { color: colors.night, fontFamily: fonts.bold, fontSize: 14 },
  invite: { backgroundColor: colors.primary, borderRadius: 11, paddingHorizontal: 9, paddingVertical: 7 },
  inviteText: { color: colors.cream, fontFamily: fonts.bold, fontSize: 12.5 },
  mine: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 18, padding: 12 },
  mineT: { color: colors.ink, fontFamily: fonts.bold, fontSize: 15 },
});
