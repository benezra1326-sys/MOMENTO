import { useState } from "react";
import { Text, View } from "react-native";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import type { MomentDetail } from "@/lib/types";
import { colors, fonts } from "@/lib/theme";
import { Avatar, Body, Button, Card, Field } from "./ui";
import { useStamp } from "./Stamp";

/** Rejoindre, accepter une invitation, annuler sa demande ; côté hôte, traiter les demandes. */
export function JoinPanel({ m, onChange }: { m: MomentDetail; onChange: () => void }) {
  const [stamp, showStamp] = useStamp();
  return (
    <View>
      <JoinPanelInner m={m} onChange={onChange} showStamp={showStamp} />
      {stamp}
    </View>
  );
}

function JoinPanelInner({ m, onChange, showStamp }: { m: MomentDetail; onChange: () => void; showStamp: (title: string, text?: string) => void }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mine = m.viewerMembership;

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      if (key === "j" || key === "a") showStamp("C'est noté !", key === "a" || m.visibility === "PUBLIC" ? "Ta place est confirmée" : "L'hôte te répond vite");
      onChange();
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const err = error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null;

  if (m.isHost) {
    const pending = (m.members ?? []).filter((x) => x.status === "PENDING" && x.kind === "REQUEST");
    return (
      <Card>
        <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 }}>
          {pending.length ? `${pending.length} demande${pending.length > 1 ? "s" : ""} à traiter` : "C'est ton Moment"}
        </Text>
        {pending.map((r) => (
          <View key={r.id} style={{ gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Avatar uri={r.user.photoUrl} name={r.user.name} size={36} />
              <Text style={{ flex: 1, color: colors.ink, fontFamily: fonts.medium }}>
                {r.user.name}
                {r.premium ? "  ✦" : ""}
              </Text>
            </View>
            {r.message ? <Body style={{ fontSize: 14 }}>« {r.message} »</Body> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button small label="Accepter" loading={busy === r.id + "a"} onPress={() => run(r.id + "a", () => api(`/api/requests/${r.id}/accept`, { method: "POST" }))} style={{ flex: 1 }} />
              <Button small variant="secondary" label="Refuser" loading={busy === r.id + "d"} onPress={() => run(r.id + "d", () => api(`/api/requests/${r.id}/decline`, { method: "POST" }))} style={{ flex: 1 }} />
            </View>
          </View>
        ))}
        {!pending.length ? <Body muted style={{ fontSize: 14 }}>{m.acceptedCount} participant{m.acceptedCount > 1 ? "s" : ""} confirmé{m.acceptedCount > 1 ? "s" : ""}.</Body> : null}
        {err}
      </Card>
    );
  }

  if (m.phase === "ended" || m.phase === "cancelled") {
    return <Card><Body muted>{m.phase === "cancelled" ? `Moment annulé${m.cancelReason ? ` : ${m.cancelReason}` : "."}` : "Ce Moment est terminé."}</Body></Card>;
  }

  if (mine?.status === "ACCEPTED") {
    return (
      <Card>
        <Text style={{ color: colors.success, fontFamily: fonts.semibold, fontSize: 16 }}>Tu y vas</Text>
        <Button small variant="ghost" label="Je ne peux plus venir" loading={busy === "c"} onPress={() => run("c", () => api(`/api/requests/${mine.id}/cancel`, { method: "POST" }))} />
        {err}
      </Card>
    );
  }

  if (mine?.status === "PENDING" && mine.kind === "INVITE" && !mine.initiatedByViewer) {
    return (
      <Card>
        <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 }}>{m.host.name} t'invite</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button small label="J'y vais" loading={busy === "a"} onPress={() => run("a", () => api(`/api/requests/${mine.id}/accept`, { method: "POST" }))} style={{ flex: 1 }} />
          <Button small variant="secondary" label="Non merci" loading={busy === "d"} onPress={() => run("d", () => api(`/api/requests/${mine.id}/decline`, { method: "POST" }))} style={{ flex: 1 }} />
        </View>
        {err}
      </Card>
    );
  }

  if (mine?.status === "PENDING") {
    return (
      <Card>
        <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 }}>Demande envoyée</Text>
        <Body muted style={{ fontSize: 14 }}>{m.host.name} te répondra bientôt.</Body>
        <Button small variant="ghost" label="Annuler ma demande" loading={busy === "c"} onPress={() => run("c", () => api(`/api/requests/${mine.id}/cancel`, { method: "POST" }))} />
        {err}
      </Card>
    );
  }

  if (m.spotsLeft <= 0) return <Card><Body muted>Ce Moment est complet.</Body></Card>;
  if (m.visibility === "INVITE_ONLY") return <Card><Body muted>Sur invitation uniquement.</Body></Card>;

  return (
    <Card>
      {m.visibility === "REQUEST" ? <Field label={`Un mot pour ${m.host.name} (facultatif)`} value={message} onChangeText={setMessage} maxLength={280} multiline /> : null}
      <Button
        label="Je viens"
        loading={busy === "j"}
        onPress={() => run("j", () => api(`/api/moments/${m.id}/join-requests`, { body: { message: message.trim() || null } }))}
      />
      {err}
    </Card>
  );
}
