import { useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useApi } from "@/lib/useApi";
import type { Availability } from "@/lib/types";
import { categoryLabel, whenFilters } from "@/lib/catalog";
import { formatDayLabel } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { Avatar, Badge, Body, Button, Chip, Empty, ErrorState, Loading, Title } from "@/components/ui";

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
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => { void list.refresh(); void mine.reload(); }} tintColor={colors.accent} />}
        ListHeaderComponent={
          <View style={{ gap: 16, marginBottom: 4 }}>
            <Title eyebrow="Qui est libre">Dispos</Title>
            <Button label="Je suis dispo" onPress={() => router.push("/dispo-nouvelle")} />
            {mine.data && mine.data.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={st.section}>Mes dispos</Text>
                {mine.data.map((a) => (
                  <DispoRow key={a.id} a={a} />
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
        renderItem={({ item }) => <DispoRow a={item} />}
        ListEmptyComponent={
          list.loading ? <Loading /> : list.error ? <ErrorState text={list.error} onRetry={list.reload} /> : <Empty title="Personne n'est dispo ici" text="Dis que tu es libre : on te verra ici." />
        }
      />
    </SafeAreaView>
  );
}

function DispoRow({ a }: { a: Availability }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => (a.isMine ? undefined : router.push(`/u/${a.person.username}`))}
      style={({ pressed }) => [st.card, pressed && !a.isMine && { opacity: 0.9 }]}
    >
      <Avatar uri={a.person.photoUrl} name={a.person.name} size={48} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={st.name}>{a.isMine ? "Toi" : a.person.name}</Text>
        <Body style={{ fontSize: 14 }}>
          {formatDayLabel(a.date)} · {a.startTime}–{a.endTime} · {a.area ? `${a.area}, ` : ""}
          {a.city}
        </Body>
        {a.categories.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {a.categories.map((c) => (
              <Badge key={c} label={categoryLabel(c)} tone={c === "adult" ? "violet" : "neutral"} />
            ))}
          </View>
        ) : null}
        {a.note ? <Body muted style={{ fontSize: 14 }}>« {a.note} »</Body> : null}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { flexDirection: "row", gap: 12, backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14 },
  name: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 },
  section: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
});
