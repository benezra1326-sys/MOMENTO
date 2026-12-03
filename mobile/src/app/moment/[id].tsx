import { Alert, Linking, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import type { MomentDetail } from "@/lib/types";
import { categoryLabel } from "@/lib/catalog";
import { API_URL } from "@/lib/config";
import { formatWhen, spotsText } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { MomentVisual } from "@/components/MomentCard";
import { JoinPanel } from "@/components/JoinPanel";
import { Circle } from "@/components/Circle";
import { Avatar, Badge, Body, ErrorState, Loading } from "@/components/ui";

export default function MomentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, refresh, reload } = useApi<{ moment: MomentDetail }>(`/api/moments/${id}`);
  const m = data?.moment;

  if (loading) return <Loading />;
  if (!m) return <ErrorState text={error ?? "Ce Moment n'existe plus."} onRetry={reload} />;
  const inCircle = m.isHost || m.viewerMembership?.status === "ACCEPTED";
  const url = `${API_URL}/moments/${m.id}`;

  function more() {
    Alert.alert(m!.title, undefined, [
      { text: "Partager", onPress: () => void Share.share(Platform.OS === "ios" ? { url } : { message: url }) },
      ...(!m!.isHost
        ? [
            {
              text: "Signaler ce Moment",
              style: "destructive" as const,
              onPress: () =>
                void api("/api/reports", { body: { momentId: m!.id, reason: "inappropriate", details: "Signalé depuis l'appli" } })
                  .then(() => Alert.alert("Merci", "L'équipe va regarder ce Moment."))
                  .catch(() => Linking.openURL(url)),
            },
          ]
        : []),
      { text: "Fermer", style: "cancel" as const },
    ]);
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} />}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen
        options={{
          title: "",
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Plus d'options" onPress={more} hitSlop={12}>
              <Ionicons name="ellipsis-horizontal" size={22} color={colors.ink} />
            </Pressable>
          ),
        }}
      />
      <MomentVisual m={m} height={340} rounded={false} />
      {/* Feuille crème qui monte sur la photo : titre, hôte, trois cases, le mot de l'hôte. */}
      <View style={st.sheet}>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Badge label={categoryLabel(m.category)} />
          {m.isAdult ? <Badge label="18+" tone="violet" /> : null}
          {m.isNew ? <Badge label="Nouveau" tone="violet" /> : null}
        </View>
        <Text style={st.title}>{m.title}</Text>
        <Pressable onPress={() => router.push(`/u/${m.host.username}`)} style={st.host} accessibilityRole="button">
          <Avatar uri={m.host.photoUrl} name={m.host.name} size={32} />
          <Text style={st.hostLine}>
            {m.isHost ? "Tu organises" : <>Proposé par <Text style={st.hostName}>{m.host.name.split(" ")[0]}</Text></>}
          </Text>
        </Pressable>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Fact label="QUAND" value={formatWhen(m.startsAt, m.timezone)} />
          <Fact label="OÙ" value={m.placeName || m.area || m.city} />
          <View style={st.fact}>
            <Text style={st.factL}>PLACES</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, marginTop: 4 }}>
              {Array.from({ length: Math.min(m.capacity, 12) }, (_, i) => (
                <View key={i} style={[st.seat, i < m.acceptedCount ? { backgroundColor: colors.primary } : { borderWidth: 2, borderColor: colors.paperLine }]} />
              ))}
            </View>
            <Text style={st.factS}>{spotsText(m.spotsLeft)}</Text>
          </View>
        </View>
        {m.address ? <Text style={st.small}>📍 {m.address}</Text> : m.addressHidden ? <Text style={st.small}>🔒 Adresse partagée avec les participants confirmés</Text> : null}
        {m.description ? <Text style={st.quote}>{m.description}</Text> : null}
        {m.vibeTags.length ? <Text style={st.small}>{m.vibeTags.map((t) => `#${t}`).join("  ")}</Text> : null}
      </View>
      <View style={{ padding: 16, gap: 16 }}>
        {m.showAttendees && m.attendees.length ? (
          <View style={{ gap: 8 }}>
            <Text style={st.section}>Ils y vont</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {m.attendees.map((p) => (
                <Pressable key={p.id} onPress={() => router.push(`/u/${p.username}`)} style={{ alignItems: "center", gap: 4, width: 64 }}>
                  <Avatar uri={p.photoUrl} name={p.name} size={44} />
                  <Text numberOfLines={1} style={{ color: colors.ink2, fontFamily: fonts.body, fontSize: 12 }}>{p.name}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        <JoinPanel m={m} onChange={reload} />
        {inCircle && m.phase !== "draft" ? <Circle momentId={m.id} /> : null}
      </View>
    </ScrollView>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={st.fact}>
      <Text style={st.factL}>{label}</Text>
      <Text style={st.factV} numberOfLines={3}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  sheet: { backgroundColor: colors.paper, marginTop: -28, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, gap: 12 },
  title: { color: colors.night, fontFamily: fonts.display, fontSize: 30, lineHeight: 31, letterSpacing: -0.8 },
  host: { flexDirection: "row", alignItems: "center", gap: 10 },
  hostLine: { color: colors.paperMuted, fontFamily: fonts.body, fontSize: 14 },
  hostName: { color: colors.night, fontFamily: fonts.bold },
  fact: { flex: 1, backgroundColor: colors.paper2, borderRadius: 14, padding: 9 },
  factL: { color: colors.paperMuted, fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.8 },
  factV: { color: colors.night, fontFamily: fonts.displayBold, fontSize: 15, marginTop: 2 },
  factS: { color: colors.night, fontFamily: fonts.semibold, fontSize: 11, marginTop: 4 },
  seat: { width: 10, height: 10, borderRadius: 3 },
  small: { color: colors.paperMuted, fontFamily: fonts.body, fontSize: 13 },
  quote: { color: colors.night, fontFamily: fonts.displayBold, fontSize: 17, lineHeight: 23, borderLeftWidth: 3, borderLeftColor: colors.coral, paddingLeft: 10 },
  section: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
});
