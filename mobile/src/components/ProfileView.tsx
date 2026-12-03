import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { PublicProfile } from "@/lib/types";
import { colors, fonts } from "@/lib/theme";
import { MomentCard, MomentVisual } from "./MomentCard";
import { Avatar, Badge, Body } from "./ui";

/** En-tête et Moments d'un profil, partagé entre « Profil » et le profil public d'un membre. */
export function ProfileView({ p, actions }: { p: PublicProfile; actions?: ReactNode }) {
  const rep = p.reputation;
  const past = [...p.hosted, ...p.attended].filter((m) => m.phase === "ended");
  const upcoming = [...p.hosted, ...p.attended].filter((m) => m.phase !== "ended" && m.phase !== "cancelled");
  const lived = past.length;
  return (
    <View style={{ gap: 20 }}>
      <View style={{ alignItems: "center", gap: 10 }}>
        <View style={{ borderRadius: 64, borderWidth: 4, borderColor: colors.paper }}>
          <Avatar uri={p.photoUrl} name={p.name} size={112} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={st.name}>{p.name}</Text>
          {p.verified ? <Ionicons name="checkmark-circle" size={20} color={colors.accent} accessibilityLabel="Profil certifié" /> : null}
        </View>
        <Body muted>
          @{p.username}
          {p.city ? ` · ${p.city}` : ""}
        </Body>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
          {p.tier === "black" ? <Badge label="Upclose Black" tone="gold" /> : p.tier === "plus" ? <Badge label="Upclose+" tone="violet" /> : null}
                    {rep?.badges.map((b) => <Badge key={b} label={b} tone="success" />)}
        </View>
        {p.bio ? <Body style={{ textAlign: "center" }}>{p.bio}</Body> : null}
        {p.interests.length > 0 ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" }}>
            {p.interests.map((i) => (
              <Badge key={i} label={i} />
            ))}
          </View>
        ) : null}
        {/* Tampons : les Moments vécus d'abord. */}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
          {[
            { n: lived, label: "Vécus", bg: colors.coral, r: "-8deg" },
            { n: p.hosted.length, label: "Créés", bg: colors.paper, r: "5deg" },
            { n: p.attended.length, label: "Rejoints", bg: colors.lilac, r: "-3deg" },
          ].map((x) => (
            <View key={x.label} style={[st.stamp, { backgroundColor: x.bg, transform: [{ rotate: x.r }] }]}>
              <Text style={st.stampN}>{x.n}</Text>
              <Text style={st.stampL}>{x.label}</Text>
            </View>
          ))}
        </View>
        {actions}
      </View>
      {past.length > 0 ? (
        <View style={{ gap: 12 }}>
          <Text style={st.section}>Carnet</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, justifyContent: "space-between" }}>
            {past.map((m, i) => (
              <Pressable key={m.id} onPress={() => router.push(`/moment/${m.id}`)} style={[st.pola, { transform: [{ rotate: `${[-3, 2.5, 1.5, -2][i % 4]}deg` }] }]}>
                <MomentVisual m={m} height={130} rounded={false} />
                <Text numberOfLines={1} style={st.polaT}>{m.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {upcoming.length > 0 ? (
        <View style={{ gap: 12 }}>
          <Text style={st.section}>Prochains Moments</Text>
          {upcoming.map((m) => (
            <MomentCard key={m.id} m={m} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  name: { color: colors.ink, fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8 },
  section: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.4 },
  stamp: { width: 86, height: 86, borderRadius: 43, alignItems: "center", justifyContent: "center" },
  stampN: { color: colors.night, fontFamily: fonts.display, fontSize: 28, lineHeight: 30 },
  stampL: { color: colors.night, fontFamily: fonts.bold, fontSize: 11 },
  pola: { width: "46%", backgroundColor: colors.paper, padding: 6, paddingBottom: 10, borderRadius: 6, gap: 6 },
  polaT: { color: colors.night, fontFamily: fonts.bold, fontSize: 12 },
});
