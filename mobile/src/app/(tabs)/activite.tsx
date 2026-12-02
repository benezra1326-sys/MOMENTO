import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import type { InvitationRow, Invitations, ToRate } from "@/lib/types";
import { formatWhen } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { Avatar, Body, Button, Card, Empty, ErrorState, Loading, Title } from "@/components/ui";

/** Activité : à noter, demandes à traiter, invitations reçues, agenda, demandes envoyées. */
export default function Activity() {
  const [data, setData] = useState<{ inv: Invitations; toRate: ToRate[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const inv = await api<Invitations>("/api/me/invitations");
      const toRate = await api<ToRate[]>("/api/me/to-rate").catch(() => []);
      setData({ inv, toRate });
      setError(null);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function act(id: string, action: "accept" | "decline" | "cancel") {
    try {
      await api(`/api/requests/${id}/${action}`, { method: "POST" });
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    }
    await load();
  }

  if (!data && error) return <ErrorState text={error} onRetry={load} />;
  if (!data) return <Loading />;
  const { inv, toRate } = data;
  const pendingInvites = inv.invitationsReceived.filter((r) => r.status === "PENDING");
  const sent = inv.requestsSent.filter((r) => r.status === "PENDING");
  const nothing = !toRate.length && !inv.requestsToReview.length && !pendingInvites.length && !inv.upcoming.length && !sent.length;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 22 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.accent} />}
      >
        <Title eyebrow="Ton agenda">Activité</Title>
        {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}

        {toRate.length > 0 && (
          <Section title="À noter">
            {toRate.map((m) => (
              <Card key={m.id}>
                <Text style={st.title}>Comment s'est passé « {m.title} » ?</Text>
                <View style={{ flexDirection: "row", gap: 4 }}>
                  {m.people.map((p) => (
                    <Avatar key={p.id} uri={p.photoUrl} name={p.name} size={30} />
                  ))}
                </View>
                <Button label={`Noter ${m.left > 1 ? `les ${m.left} personnes` : "la personne"}`} small onPress={() => router.push(`/noter/${m.id}`)} />
              </Card>
            ))}
          </Section>
        )}

        {inv.requestsToReview.length > 0 && (
          <Section title="Demandes à traiter">
            {inv.requestsToReview.map((r) => (
              <Row key={r.id} r={r} subtitle={`veut rejoindre « ${r.moment.title} »`}>
                <Button label="Accepter" small onPress={() => act(r.id, "accept")} style={{ flex: 1 }} />
                <Button label="Refuser" small variant="secondary" onPress={() => act(r.id, "decline")} style={{ flex: 1 }} />
              </Row>
            ))}
          </Section>
        )}

        {pendingInvites.length > 0 && (
          <Section title="Invitations reçues">
            {pendingInvites.map((r) => (
              <Row key={r.id} r={r} who={r.moment.host} subtitle={`t'invite à « ${r.moment.title} »`}>
                <Button label="J'y vais" small onPress={() => act(r.id, "accept")} style={{ flex: 1 }} />
                <Button label="Non merci" small variant="secondary" onPress={() => act(r.id, "decline")} style={{ flex: 1 }} />
              </Row>
            ))}
          </Section>
        )}

        {inv.upcoming.length > 0 && (
          <Section title="À venir">
            {inv.upcoming.map((r) => (
              <MomentLine key={r.id} r={r} />
            ))}
          </Section>
        )}

        {sent.length > 0 && (
          <Section title="Demandes envoyées">
            {sent.map((r) => (
              <Row key={r.id} r={r} who={r.moment.host} subtitle={`« ${r.moment.title} » · en attente`}>
                <Button label="Annuler ma demande" small variant="ghost" onPress={() => act(r.id, "cancel")} />
              </Row>
            ))}
          </Section>
        )}

        {nothing ? <Empty title="Rien de prévu" text="Rejoins un Moment du feed ou crée le tien." action={<Button label="Voir le feed" small onPress={() => router.push("/")} />} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.section}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ r, who, subtitle, children }: { r: InvitationRow; who?: InvitationRow["user"]; subtitle: string; children: React.ReactNode }) {
  const person = who ?? r.user;
  return (
    <Card>
      <Pressable onPress={() => router.push(`/moment/${r.moment.id}`)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Avatar uri={person.photoUrl} name={person.name} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={st.name}>{person.name}</Text>
          <Body muted style={{ fontSize: 14 }} numberOfLines={2}>
            {subtitle}
          </Body>
        </View>
      </Pressable>
      {r.message ? <Body style={{ fontSize: 14 }}>« {r.message} »</Body> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>{children}</View>
    </Card>
  );
}

function MomentLine({ r }: { r: InvitationRow }) {
  return (
    <Pressable onPress={() => router.push(`/moment/${r.moment.id}`)} style={({ pressed }) => [st.line, pressed && { opacity: 0.9 }]}>
      <View style={{ flex: 1 }}>
        <Text style={st.name} numberOfLines={1}>
          {r.moment.title}
        </Text>
        <Body muted style={{ fontSize: 14 }}>
          {formatWhen(r.moment.startsAt, r.moment.timezone)} · {r.moment.city}
        </Body>
      </View>
      <Text style={{ color: colors.accent, fontFamily: fonts.semibold }}>Ouvrir</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  section: { color: colors.muted, fontFamily: fonts.semibold, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.8 },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 18 },
  name: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 14 },
});
