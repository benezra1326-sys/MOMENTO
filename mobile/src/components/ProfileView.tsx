import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { PublicProfile } from "@/lib/types";
import { colors, fonts } from "@/lib/theme";
import { MomentCard } from "./MomentCard";
import { Avatar, Badge, Body } from "./ui";

/** En-tête et Moments d'un profil, partagé entre « Profil » et le profil public d'un membre. */
export function ProfileView({ p, actions }: { p: PublicProfile; actions?: ReactNode }) {
  const rep = p.reputation;
  return (
    <View style={{ gap: 20 }}>
      <View style={{ alignItems: "center", gap: 10 }}>
        <Avatar uri={p.photoUrl} name={p.name} size={96} />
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
          {rep && rep.count > 0 ? <Badge label={`★ ${rep.avg.toFixed(1)} · ${rep.count} avis`} tone="coral" /> : null}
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
        {actions}
      </View>
      {p.hosted.length > 0 ? (
        <View style={{ gap: 12 }}>
          <Text style={st.section}>Ses Moments</Text>
          {p.hosted.map((m) => (
            <MomentCard key={m.id} m={m} />
          ))}
        </View>
      ) : null}
      {p.attended.length > 0 ? (
        <View style={{ gap: 12 }}>
          <Text style={st.section}>Moments partagés</Text>
          {p.attended.map((m) => (
            <MomentCard key={m.id} m={m} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  name: { color: colors.ink, fontFamily: fonts.display, fontSize: 26 },
  section: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
});
