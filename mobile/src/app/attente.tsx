import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "@/lib/auth";
import { api, errorText } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";
import { Body, Button, Card, Field, H2, Loading, Title } from "@/components/ui";

type State = { member: boolean; status: string; appliedAt: string | null; note: string; sponsor: string; instagram: string; certified: boolean; certificationPending: boolean };

/** Liste d'attente (lancement sur invitation) : vérification vidéo + Instagram, ou code d'invitation. */
export default function Waitlist() {
  const { refreshMe, signOut } = useAuth();
  const [s, setS] = useState<State | null>(null);
  const [instagram, setInstagram] = useState("");
  const [note, setNote] = useState("");
  const [sponsor, setSponsor] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<State>("/api/me/attente");
      if (d.member) return void refreshMe();
      setS(d);
      setInstagram((v) => v || d.instagram);
      setNote((v) => v || d.note);
      setSponsor((v) => v || d.sponsor);
    } catch (e) {
      setError(errorText(e));
    }
  }, [refreshMe]);
  useFocusEffect(useCallback(() => void load(), [load]));
  useEffect(() => void load(), [load]);

  async function apply() {
    setBusy("apply");
    setError(null);
    try {
      const r = await api<{ member: boolean; instagram?: string }>("/api/me/attente", { body: { instagram, note, sponsor } });
      if (r.member) return void (await refreshMe());
      setS((p) => (p ? { ...p, appliedAt: new Date().toISOString(), instagram: r.instagram ?? instagram } : p));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function redeem() {
    setBusy("code");
    setCodeError(null);
    try {
      await api("/api/me/attente/code", { body: { code } });
      await refreshMe();
    } catch (e) {
      setCodeError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  if (!s) return error ? <View style={{ flex: 1, padding: 24, backgroundColor: colors.bg }}><Body>{error}</Body></View> : <Loading />;
  const videoDone = s.certified || s.certificationPending;
  const declined = s.status === "DECLINED";

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 64, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Title eyebrow="Liste d'attente">{declined ? "Pas pour le moment" : s.appliedAt ? "Ta demande est envoyée" : "Upclose s'ouvre petit à petit"}</Title>
        <Body muted>
          {declined
            ? "On ouvre Upclose doucement. Ta demande n'a pas été retenue cette fois. Une invitation d'un membre t'ouvre l'accès à tout moment."
            : s.appliedAt
              ? "On regarde chaque demande à la main et on te répond vite. Une invitation d'un membre t'ouvre l'accès tout de suite."
              : "Upclose est sur invitation pour garder la confiance : des gens vrais, vérifiés, qui viennent vraiment. Ce n'est pas une question de nombre d'abonnés."}
        </Body>

        {!declined && !s.appliedAt && (
          <Card style={{ gap: 12 }}>
            <H2>Ta demande d'entrée</H2>
            <Text style={{ color: colors.ink, fontFamily: fonts.semibold }}>1. Ta photo et une courte vidéo</Text>
            <Body muted>{s.certified ? "Profil vérifié." : s.certificationPending ? "Vidéo reçue, on la vérifie." : "Une vraie photo de toi, puis une vidéo de ton visage de moins d'une minute."}</Body>
            {!videoDone && <Button label="Vérifier mon profil" variant="secondary" onPress={() => router.push("/certification")} />}
            <Field label="2. Ton Instagram" placeholder="@prenom.nom" autoCapitalize="none" autoCorrect={false} value={instagram} onChangeText={setInstagram} />
            <Field label="3. Ce que tu aimerais vivre (facultatif)" placeholder="Un padel le dimanche…" value={note} onChangeText={setNote} multiline maxLength={300} />
            <Field label="4. Un membre te connaît ? (facultatif)" placeholder="@pseudo" autoCapitalize="none" autoCorrect={false} value={sponsor} onChangeText={setSponsor} />
            {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
            <Button label="Envoyer ma demande" onPress={apply} loading={busy === "apply"} disabled={!videoDone || !instagram.trim()} />
          </Card>
        )}

        <Card style={{ gap: 12 }}>
          <H2>Tu as une invitation ?</H2>
          <Body muted>Colle le lien ou le code reçu d'un membre : tu entres tout de suite.</Body>
          <Field label="Code d'invitation" placeholder="K7M2QX9P" autoCapitalize="characters" autoCorrect={false} value={code} onChangeText={setCode} error={codeError} />
          <Button label="Entrer" onPress={redeem} loading={busy === "code"} disabled={code.trim().length < 6} />
        </Card>

        <Button label="Se déconnecter" variant="ghost" onPress={() => void signOut()} />
        <View style={{ height: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
