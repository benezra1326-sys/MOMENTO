import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { MomentCard as Card } from "@/lib/types";
import { colors, fonts, radius, textThemes } from "@/lib/theme";
import { mediaUri } from "@/lib/config";
import { formatWhen, spotsText } from "@/lib/format";
import { Avatar, Badge } from "./ui";

/** Une seule pastille par carte, par ordre d'importance (comme sur le site). */
function badgeOf(m: Card): { label: string; tone: "coral" | "violet" | "neutral" | "gold" } | null {
  if (m.phase === "cancelled") return { label: "Annulé", tone: "neutral" };
  if (m.phase === "ongoing") return { label: "En cours", tone: "coral" };
  if (m.isAdult) return { label: "18+", tone: "violet" };
  if (m.boosted) return { label: "Mis en avant", tone: "gold" };
  if (m.isNew) return { label: "Nouveau", tone: "coral" };
  return null;
}

export function MomentVisual({ m, height = 220, rounded = true }: { m: Card; height?: number; rounded?: boolean }) {
  const uri = mediaUri(m.mediaType === "VIDEO" ? m.posterUrl : m.mediaUrl);
  const r = rounded ? { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg } : null;
  if (m.mediaType !== "TEXT" && uri) {
    return (
      <View style={[{ height, overflow: "hidden", backgroundColor: colors.surface2 }, r]}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        {m.mediaType === "VIDEO" ? (
          <View style={s.play}>
            <Ionicons name="play" size={16} color={colors.cream} />
          </View>
        ) : null}
      </View>
    );
  }
  const g = textThemes[m.textTheme ?? "dusk"] ?? textThemes.dusk;
  return (
    <LinearGradient colors={g} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ height, padding: 20, justifyContent: "flex-end" }, r]}>
      <Text style={s.textCard} numberOfLines={4}>
        {m.title}
      </Text>
    </LinearGradient>
  );
}

export function MomentCard({ m }: { m: Card }) {
  const badge = badgeOf(m);
  const pending = m.viewerMembership?.status === "PENDING";
  const accepted = m.viewerMembership?.status === "ACCEPTED";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${m.title}, ${formatWhen(m.startsAt, m.timezone)}, ${m.city}`}
      onPress={() => router.push(`/moment/${m.id}`)}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.92 }]}
    >
      <View>
        <MomentVisual m={m} />
        {badge ? (
          <View style={{ position: "absolute", top: 12, left: 12 }}>
            <Badge label={badge.label} tone={badge.tone} />
          </View>
        ) : null}
      </View>
      <View style={s.body}>
        <Text style={s.title} numberOfLines={2}>
          {m.title}
        </Text>
        <Text style={s.meta} numberOfLines={1}>
          {formatWhen(m.startsAt, m.timezone)} · {m.area ? `${m.area}, ` : ""}
          {m.city}
        </Text>
        <View style={s.row}>
          <Avatar uri={m.host.photoUrl} name={m.host.name} size={26} />
          <Text style={s.host} numberOfLines={1}>
            {m.isHost ? "Ton Moment" : m.host.name}
            {m.hostRating ? `  ★ ${m.hostRating.avg.toFixed(1)}` : ""}
          </Text>
          <Text style={[s.spots, m.spotsLeft <= 0 && { color: colors.muted }]}>
            {accepted ? "Tu y vas" : pending ? "Demande envoyée" : spotsText(m.spotsLeft)}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  body: { padding: 14, gap: 6 },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
  meta: { color: colors.ink2, fontFamily: fonts.body, fontSize: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  host: { flex: 1, color: colors.ink2, fontFamily: fonts.medium, fontSize: 13 },
  spots: { color: colors.accent, fontFamily: fonts.semibold, fontSize: 13 },
  textCard: { color: colors.cream, fontFamily: "Fraunces_600SemiBold", fontSize: 26, lineHeight: 31 },
  play: { position: "absolute", right: 12, bottom: 12, width: 32, height: 32, borderRadius: 16, backgroundColor: "#0008", alignItems: "center", justifyContent: "center" },
});
