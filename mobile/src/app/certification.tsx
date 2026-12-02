import { useEffect, useRef, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colors, fonts } from "@/lib/theme";
import { Body, Button, Card, Field, Loading } from "@/components/ui";

type State = { verified: boolean; status: "none" | "pending" | "approved" | "rejected"; reason: string; hasPhoto: boolean; hasBirthDate: boolean };
type Step = { id: string; label: string; icon: string };

/**
 * Certification du profil, comme sur le site : une courte vidéo guidée du visage, caméra en direct.
 * Le serveur tire l'ordre des mouvements ; on prend une image à chaque mouvement, puis l'IA et l'équipe vérifient.
 */
export default function Certification() {
  const { refreshMe } = useAuth();
  const [state, setState] = useState<State | null>(null);
  const [birthDate, setBirthDate] = useState("");
  const [run, setRun] = useState<{ id: string; steps: Step[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  async function load() {
    try {
      setState(await api<State>("/api/me/verification"));
    } catch (e) {
      setError(errorText(e));
    }
  }
  useEffect(() => {
    void load();
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      if (!permission?.granted) {
        const p = await requestPermission();
        if (!p.granted) throw new Error("camera");
      }
      const body = state?.hasBirthDate ? {} : { birthDate: toIso(birthDate) };
      setRun(await api<{ id: string; steps: Step[] }>("/api/me/verification", { body }));
    } catch (e) {
      setError(e instanceof Error && e.message === "camera" ? "Autorise l'appareil photo dans les réglages du téléphone pour continuer." : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (run) {
    return (
      <Capture
        run={run}
        onDone={async (result, err) => {
          setRun(null);
          if (err) setError(err);
          if (result) setState(result);
          await refreshMe().catch(() => undefined);
        }}
      />
    );
  }

  if (!state) return error ? <Body muted style={{ padding: 24 }}>{error}</Body> : <Loading />;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      {state.verified ? (
        <Card>
          <Text style={st.title}>Ton profil est certifié</Text>
          <Body muted>Le badge apparaît sur ton profil et tes Moments.</Body>
          <Button label="Continuer" onPress={() => router.back()} />
        </Card>
      ) : state.status === "pending" ? (
        <Card>
          <Text style={st.title}>Vérification en cours</Text>
          <Body muted>On regarde ta vidéo. Tu recevras une notification dès que c'est validé, en général en quelques minutes.</Body>
          <Button label="Actualiser" variant="secondary" onPress={load} />
        </Card>
      ) : (
        <>
          <Text style={st.title}>Certifie ton profil</Text>
          <Body>
            Pour que tout le monde sache qui vient vraiment, on vérifie que tu ressembles à ta photo. La caméra s'ouvre, tu suis 6 consignes simples : ça prend 20 secondes.
          </Body>
          <Body muted style={{ fontSize: 14 }}>Les images restent privées : seule l'équipe de modération peut les voir.</Body>
          {state.status === "rejected" ? <Body style={{ color: colors.danger }}>Dernier essai refusé{state.reason ? ` : ${state.reason}` : "."} Tu peux recommencer.</Body> : null}
          {!state.hasPhoto ? (
            <Card>
              <Body>Ajoute d'abord une photo de profil où l'on voit bien ton visage.</Body>
              <Button label="Ajouter ma photo" onPress={() => router.push("/profil-modifier")} />
            </Card>
          ) : (
            <>
              {!state.hasBirthDate ? <Field label="Date de naissance (JJ/MM/AAAA)" value={birthDate} onChangeText={setBirthDate} keyboardType="numbers-and-punctuation" maxLength={10} placeholder="14/02/1995" /> : null}
              {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
              <Button label="Ouvrir la caméra" onPress={start} loading={busy} disabled={!state.hasBirthDate && !toIso(birthDate)} />
            </>
          )}
        </>
      )}
      {error && !state.hasPhoto ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
    </ScrollView>
  );
}

/** « 14/02/1995 » → « 1995-02-14 » (ou vide si incomplet). */
function toIso(v: string) {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v.trim());
  if (!m) return "";
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function Capture({ run, onDone }: { run: { id: string; steps: Step[] }; onDone: (s: State | null, err?: string) => void }) {
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(3);
  const [sending, setSending] = useState(false);
  const shots = useRef<string[]>([]);

  useEffect(() => {
    if (!ready || sending) return;
    if (count > 0) {
      const t = setTimeout(() => setCount((c) => c - 1), 700);
      return () => clearTimeout(t);
    }
    let cancelled = false;
    (async () => {
      try {
        const pic = await camera.current?.takePictureAsync({ quality: 0.6, skipProcessing: false });
        if (!pic || cancelled) return;
        shots.current.push(pic.uri);
        if (index + 1 < run.steps.length) {
          setIndex(index + 1);
          setCount(2);
        } else {
          setSending(true);
          const form = new FormData();
          for (const [i, uri] of shots.current.entries()) {
            if (Platform.OS === "web") form.append(`frame${i}`, await (await fetch(uri)).blob(), `frame${i}.jpg`);
            else form.append(`frame${i}`, { uri, name: `frame${i}.jpg`, type: "image/jpeg" } as unknown as Blob);
          }
          const result = await api<State>(`/api/me/verification/${run.id}`, { form });
          onDone(result);
        }
      } catch (e) {
        onDone(null, errorText(e));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, count, index, sending]);

  const step = run.steps[index];
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="front" onCameraReady={() => setReady(true)} />
      <View style={st.overlay}>
        {sending ? (
          <>
            <Text style={st.big}>Envoi…</Text>
            <Text style={st.small}>On vérifie ta vidéo.</Text>
          </>
        ) : (
          <>
            <Text style={{ fontSize: 56 }}>{step.icon}</Text>
            <Text style={st.big}>{step.label}</Text>
            <Text style={st.small}>
              {index + 1} / {run.steps.length} {count > 0 ? `· ${count}` : ""}
            </Text>
          </>
        )}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 24 },
  overlay: { position: "absolute", left: 0, right: 0, bottom: 60, alignItems: "center", gap: 8, padding: 20, backgroundColor: "#0009" },
  big: { color: colors.cream, fontFamily: fonts.semibold, fontSize: 22, textAlign: "center" },
  small: { color: colors.ink2, fontFamily: fonts.medium, fontSize: 15 },
});
