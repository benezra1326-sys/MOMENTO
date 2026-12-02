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
      <MomentVisual m={m} height={300} rounded={false} />
      <View style={{ padding: 16, gap: 16 }}>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Badge label={categoryLabel(m.category)} />
          {m.isAdult ? <Badge label="18+" tone="violet" /> : null}
          {m.boosted ? <Badge label="Mis en avant" tone="gold" /> : null}
          {m.isNew ? <Badge label="Nouveau" tone="coral" /> : null}
        </View>
        <Text style={st.title}>{m.title}</Text>
        <View style={{ gap: 6 }}>
          <Info icon="time-outline" text={formatWhen(m.startsAt, m.timezone)} />
          <Info icon="location-outline" text={[m.placeName, m.area, m.city].filter(Boolean).join(", ")} />
          {m.address ? <Info icon="navigate-outline" text={m.address} /> : m.addressHidden ? <Info icon="lock-closed-outline" text="Adresse partagée avec les participants confirmés" /> : null}
          <Info icon="people-outline" text={`${m.acceptedCount} / ${m.capacity} · ${spotsText(m.spotsLeft)}`} />
        </View>
        <Pressable onPress={() => router.push(`/u/${m.host.username}`)} style={st.host} accessibilityRole="button">
          <Avatar uri={m.host.photoUrl} name={m.host.name} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={st.hostName}>{m.isHost ? "Tu organises" : m.host.name}</Text>
            <Body muted style={{ fontSize: 13 }}>{m.hostRating ? `★ ${m.hostRating.avg.toFixed(1)} · ${m.hostRating.count} avis` : "Hôte"}</Body>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
        <Body>{m.description}</Body>
        {m.vibeTags.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {m.vibeTags.map((t) => (
              <Badge key={t} label={`#${t}`} />
            ))}
          </View>
        ) : null}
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

function Info({ icon, text }: { icon: React.ComponentProps<typeof Ionicons>["name"]; text: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      <Text style={{ color: colors.ink2, fontFamily: fonts.body, fontSize: 15, flex: 1 }}>{text}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  host: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 12 },
  hostName: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 },
  section: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
});
