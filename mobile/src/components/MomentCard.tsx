import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { MomentCard as Card } from "@/lib/types";
import { colors, fonts, radius, textThemes } from "@/lib/theme";
import { mediaUri } from "@/lib/config";
import { formatWhen, spotsText, ticketDate } from "@/lib/format";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import { Avatar, Badge, Button } from "./ui";
import { useStamp } from "./Stamp";

/** Une seule pastille par carte, par ordre d'importance (comme sur le site). */
function badgeOf(m: Card): { label: string; tone: "coral" | "violet" | "neutral" | "gold" } | null {
  if (m.phase === "cancelled") return { label: "Annulé", tone: "neutral" };
  if (m.phase === "ongoing") return { label: "En cours", tone: "coral" };
  if (m.isAdult) return { label: "18+", tone: "violet" };
  if (m.boosted) return { label: "Mis en avant", tone: "gold" };
  if (m.isNew) return { label: "Nouveau", tone: "violet" };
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
  const [local, setLocal] = useState<Card["viewerMembership"] | undefined>(undefined);
  const ms = local !== undefined ? local : m.viewerMembership;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stamp, showStamp] = useStamp();
  const pending = ms?.status === "PENDING";
  const accepted = ms?.status === "ACCEPTED";
  const { day, time } = ticketDate(m.startsAt, m.timezone);
  const where = [m.area, m.city].filter(Boolean).join(", ");
  const going = m.acceptedCount || m.attendeesPreview.length;
  // « Je viens » directement sur le ticket, quand une simple demande suffit.
  const canJoin = !m.isHost && !ms && (m.phase === "upcoming" || m.phase === "ongoing") && m.visibility !== "INVITE_ONLY" && m.spotsLeft > 0;

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ id: string; status: "PENDING" | "ACCEPTED" }>(`/api/moments/${m.id}/join-requests`, { body: { message: null } });
      setLocal({ id: r.id, kind: "REQUEST", status: r.status, initiatedByViewer: true } as Card["viewerMembership"]);
      showStamp("C'est noté !", r.status === "ACCEPTED" ? "Ta place est confirmée" : "L'hôte te répond vite");
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${m.title}, ${formatWhen(m.startsAt, m.timezone)}, ${m.city}`}
        onPress={() => router.push(`/moment/${m.id}`)}
        style={({ pressed }) => [pressed && { opacity: 0.94 }]}
      >
        <View>
          <MomentVisual m={m} height={320} />
          {m.mediaType !== "TEXT" ? (
            <LinearGradient colors={["transparent", "rgba(0,0,0,0.8)"]} style={s.shade}>
              <Text style={s.photoTitle} numberOfLines={3}>
                {m.title}
              </Text>
            </LinearGradient>
          ) : null}
          {accepted || pending || m.isHost ? (
            <View style={s.sticker}>
              <Badge label={m.isHost ? "Ton Moment" : accepted ? "Tu y vas" : "Demande envoyée"} tone={accepted ? "success" : "coral"} />
            </View>
          ) : badge ? (
            <View style={s.sticker}>
              <Badge label={badge.label} tone={badge.tone} />
            </View>
          ) : m.spotsLeft > 0 && m.spotsLeft <= 2 ? (
            <View style={s.sticker}>
              <Badge label={m.spotsLeft === 1 ? "Dernière place" : `Plus que ${m.spotsLeft} places`} tone="coral" />
            </View>
          ) : null}
        </View>
        <View style={s.stub}>
          <View style={[s.notch, { left: -9 }]} />
          <View style={[s.notch, { right: -9 }]} />
          <View style={s.dash} />
          <View style={s.row}>
            <View style={s.date}>
              <Text style={s.dateDay}>{day}</Text>
              <Text style={s.dateTime}>{time}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.place} numberOfLines={1}>
                {m.placeName || where}
              </Text>
              <Text style={s.where} numberOfLines={1}>
                {m.placeName ? where : spotsText(m.spotsLeft)}
              </Text>
            </View>
          </View>
          <View style={[s.row, { marginTop: 10 }]}>
            <Avatar uri={m.host.photoUrl} name={m.host.name} size={30} />
            <View style={{ flex: 1 }}>
              <Text style={s.host} numberOfLines={1}>
                {m.host.name}
              </Text>
              <Text style={s.where} numberOfLines={1}>
                {going > 1 ? `${going} y vont déjà` : going === 1 ? "1 personne y va déjà" : "Sois parmi les premiers"}
              </Text>
            </View>
            <View style={{ flexDirection: "row" }}>
              {m.attendeesPreview.slice(0, 3).map((p, i) => (
                <View key={p.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 14, borderWidth: 2, borderColor: colors.paper }}>
                  <Avatar uri={p.photoUrl} name={p.name} size={24} />
                </View>
              ))}
            </View>
          </View>
        </View>
      </Pressable>
      {canJoin ? (
        <View style={s.joinWrap}>
          <Button label="Je viens" loading={busy} onPress={join} />
          {error ? <Text style={s.error}>{error}</Text> : null}
        </View>
      ) : (
        <View style={s.stubEnd} />
      )}
      {stamp}
    </View>
  );
}

const s = StyleSheet.create({
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingBottom: 14, paddingTop: 60 },
  photoTitle: { color: "#fff", fontFamily: fonts.display, fontSize: 27, lineHeight: 28, letterSpacing: -0.6 },
  sticker: { position: "absolute", top: 12, left: 12 },
  stub: { backgroundColor: colors.paper, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 },
  stubEnd: { backgroundColor: colors.paper, height: 12, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  joinWrap: { backgroundColor: colors.paper, paddingHorizontal: 14, paddingBottom: 14, paddingTop: 8, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg, gap: 6 },
  notch: { position: "absolute", top: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.bg },
  dash: { position: "absolute", top: -1, left: 16, right: 16, borderTopWidth: 2, borderStyle: "dashed", borderColor: colors.paperLine },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  date: { width: 62, alignItems: "center", backgroundColor: colors.night, borderRadius: 12, paddingVertical: 6 },
  dateDay: { color: colors.coral, fontFamily: fonts.bold, fontSize: 10.5, letterSpacing: 0.6 },
  dateTime: { color: colors.cream, fontFamily: fonts.display, fontSize: 20 },
  place: { color: colors.night, fontFamily: fonts.bold, fontSize: 15 },
  where: { color: colors.paperMuted, fontFamily: fonts.body, fontSize: 13 },
  host: { color: colors.night, fontFamily: fonts.bold, fontSize: 13 },
  error: { color: "#b3243f", fontFamily: fonts.semibold, fontSize: 13, textAlign: "center" },
  textCard: { color: colors.cream, fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  play: { position: "absolute", right: 12, bottom: 12, width: 32, height: 32, borderRadius: 16, backgroundColor: "#0008", alignItems: "center", justifyContent: "center" },
});
