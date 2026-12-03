import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import { useAuth } from "@/lib/auth";
import type { Draft } from "@/lib/types";
import { slots, visibilities, visibleCategories } from "@/lib/catalog";
import { deviceTimeZone, formatDayLabel, localDate } from "@/lib/format";
import { mediaUri } from "@/lib/config";
import { pickAndUpload } from "@/lib/upload";
import { colors, fonts, textThemes } from "@/lib/theme";
import { Body, Button, Card, Chip, Field } from "@/components/ui";
import { BackButton } from "@/components/BackButton";
import { categoryLabel } from "@/lib/catalog";

const EXAMPLES = ["Apéro sur un rooftop vendredi 20 h, 6 personnes", "Dîner à Puente Romano samedi soir", "Brunch dimanche 11 h"];
const TIMES = ["09:00", "11:00", "13:00", "17:00", "19:00", "20:00", "21:00", "22:00", "23:00"];
const CAPACITIES = [2, 4, 6, 8, 10, 15, 20];

/**
 * Créer : le formulaire est là tout de suite, tout sur un écran, avec des choix en un appui.
 * L'assistant reste en option : une phrase remplit le formulaire, qu'on ajuste avant de publier.
 */
export default function Create() {
  const [kind, setKind] = useState<"moment" | "availability">("moment");
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [version, setVersion] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setBusy(true);
    setError(null);
    try {
      const d = await api<Draft>("/api/ai/draft", { body: { text, kind } });
      setDraft(d);
      setKind(d.kind === "availability" ? "availability" : "moment");
      setVersion((v) => v + 1);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setDraft(emptyDraft());
    setText("");
    setVersion((v) => v + 1);
  }

  function leave() {
    reset();
    router.navigate("/");
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <BackButton onPress={leave} />
            <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.8, flex: 1 }}>Créer un Moment</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {(["moment", "availability"] as const).map((k) => {
              const on = kind === k;
              const tint = k === "moment" ? colors.coral : colors.lilac;
              return (
                <Pressable
                  key={k}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => setKind(k)}
                  style={({ pressed }) => ({ flex: 1, borderRadius: 22, padding: 14, gap: 4, backgroundColor: on ? tint : colors.surface, transform: [{ scale: pressed ? 0.97 : 1 }] })}
                >
                  <Text style={{ fontSize: 26 }}>{k === "moment" ? "🙌" : "👀"}</Text>
                  <Text style={{ color: on ? colors.night : colors.ink, fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.5 }}>{k === "moment" ? "J'invite" : "J'ai envie"}</Text>
                  <Text style={{ color: on ? colors.night : colors.muted, fontFamily: fonts.semibold, fontSize: 12.5 }}>{k === "moment" ? "Je crée un Moment" : "Je publie une dispo"}</Text>
                </Pressable>
              );
            })}
          </View>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="sparkles" size={16} color={colors.accent} />
              <Text style={{ color: colors.ink2, fontFamily: fonts.medium, flex: 1 }}>Une phrase, je remplis tout pour toi (facultatif)</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
              <View style={{ flex: 1 }}>
                <Field label="" value={text} onChangeText={setText} maxLength={600} placeholder={EXAMPLES[0]} onSubmitEditing={() => text.trim().length >= 4 && void ask()} />
              </View>
              <Button label="" small onPress={ask} loading={busy} disabled={text.trim().length < 4} icon={<Ionicons name="arrow-forward" size={18} color={colors.cream} />} />
            </View>
            {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
          </Card>
          {kind === "availability" ? (
            <DispoDraft key={`d${version}`} draft={draft} onDone={reset} />
          ) : (
            <MomentDraft key={`m${version}`} draft={draft} onDone={reset} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function emptyDraft(): Draft {
  return { kind: "moment", title: "", description: "", category: "drinks", city: "", area: "", date: null, time: null, slot: null, capacity: 6, vibeTags: [], note: "", engine: "rules" } as Draft;
}

function nextDays(n = 14) {
  return Array.from({ length: n }, (_, i) => localDate(new Date(Date.now() + i * 86400000)));
}

function MomentDraft({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const { me } = useAuth();
  const days = nextDays();
  const [f, setF] = useState({
    title: draft.title,
    description: draft.description,
    category: draft.category || "drinks",
    city: draft.city || me?.city || "",
    area: draft.area,
    placeName: "",
    date: draft.date ?? days[0],
    time: draft.time ?? "20:00",
    capacity: String(draft.capacity ?? 6),
    visibility: "REQUEST",
    textTheme: "dusk",
  });
  const [cover, setCover] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function addPhoto() {
    setUploading(true);
    setError(null);
    try {
      const url = await pickAndUpload("cover");
      if (url) setCover(url);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setUploading(false);
    }
  }

  async function publish() {
    setBusy(true);
    setError(null);
    try {
      const out = await api<{ id: string }>("/api/moments", {
        body: {
          title: f.title.trim(),
          // La description est facultative ici : on en compose une courte si elle manque.
          description: f.description.trim().length >= 10 ? f.description : `${f.title.trim()} · ${categoryLabel(f.category)}${f.placeName ? ` à ${f.placeName}` : ""}`.padEnd(10, "."),
          category: f.category,
          vibeTags: draft.vibeTags,
          mediaType: cover ? "IMAGE" : "TEXT",
          mediaUrl: cover,
          textTheme: cover ? null : f.textTheme,
          city: f.city,
          area: f.area,
          placeName: f.placeName,
          startsAtLocal: `${f.date}T${f.time}`,
          timezone: deviceTimeZone(),
          capacity: Number(f.capacity) || 1,
          visibility: f.visibility,
          publish: true,
        },
      });
      onDone();
      router.push(`/moment/${out.id}`);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 16 }}>
      {draft.engine === "claude" ? <Body muted>Formulaire rempli par l'assistant. Ajuste si besoin, puis publie.</Body> : null}
      <Field label="Titre" value={f.title} onChangeText={set("title")} maxLength={80} placeholder="Apéro rooftop, dîner, club…" />
      <Group label="Catégorie">
        {visibleCategories(!!me?.showAdult).map((c) => (
          <Chip key={c.id} label={c.label} active={f.category === c.id} onPress={() => set("category")(c.id)} />
        ))}
      </Group>
      <Row label="Jour">
        {days.map((d) => (
          <Chip key={d} label={formatDayLabel(d)} active={f.date === d} onPress={() => set("date")(d)} />
        ))}
      </Row>
      <Row label="Heure">
        {TIMES.map((t) => (
          <Chip key={t} label={t.replace(":00", " h")} active={f.time === t} onPress={() => set("time")(t)} />
        ))}
      </Row>
      <Field label="Autre heure (HH:MM)" value={f.time} onChangeText={set("time")} keyboardType="numbers-and-punctuation" maxLength={5} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Ville" value={f.city} onChangeText={set("city")} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Lieu" value={f.placeName} onChangeText={set("placeName")} placeholder="Nobu, Pangea…" />
        </View>
      </View>
      <Row label="Places">
        {CAPACITIES.map((n) => (
          <Chip key={n} label={String(n)} active={f.capacity === String(n)} onPress={() => set("capacity")(String(n))} />
        ))}
      </Row>
      <Group label="Qui peut venir">
        {visibilities.map((v) => (
          <Chip key={v.id} label={v.label} active={f.visibility === v.id} onPress={() => set("visibility")(v.id)} />
        ))}
      </Group>
      <Field label="L'ambiance (facultatif)" value={f.description} onChangeText={set("description")} multiline maxLength={2000} />
      <Pressable onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Ajouter une photo">
        {cover ? (
          <Image source={{ uri: mediaUri(cover)! }} style={{ height: 200, borderRadius: 20 }} contentFit="cover" />
        ) : (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 16 }}>
            <Ionicons name="image-outline" size={22} color={colors.accent} />
            <Text style={{ color: colors.ink2, fontFamily: fonts.medium }}>{uploading ? "Envoi…" : "Ajouter une photo (facultatif)"}</Text>
          </Card>
        )}
      </Pressable>
      {!cover ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {Object.entries(textThemes).map(([id, g]) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`Couleur ${id}`}
              onPress={() => set("textTheme")(id)}
              style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: g[0], borderWidth: f.textTheme === id ? 3 : 0, borderColor: colors.cream }}
            />
          ))}
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button label="Publier le Moment" onPress={publish} loading={busy} disabled={uploading || f.title.trim().length < 3 || f.city.trim().length < 2} />
    </View>
  );
}

function DispoDraft({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const { me } = useAuth();
  const days = nextDays(7);
  const [date, setDate] = useState(draft.date ?? days[0]);
  const [slot, setSlot] = useState(draft.slot ?? "evening");
  const [city, setCity] = useState(draft.city || me?.city || "");
  const [note, setNote] = useState(draft.note);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function publish() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/availabilities", {
        body: { date, slot, city, area: draft.area, categories: draft.category && draft.category !== "other" ? [draft.category] : [], note, timezone: deviceTimeZone() },
      });
      onDone();
      router.push("/dispos");
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 16 }}>
      <Row label="Quand">
        {days.map((d) => (
          <Chip key={d} label={formatDayLabel(d)} active={date === d} onPress={() => setDate(d)} />
        ))}
      </Row>
      <Group label="Créneau">
        {slots.map((s) => (
          <Chip key={s.id} label={s.label} active={slot === s.id} onPress={() => setSlot(s.id)} />
        ))}
      </Group>
      <Field label="Ville" value={city} onChangeText={setCity} />
      <Field label="Un mot (facultatif)" value={note} onChangeText={setNote} multiline maxLength={200} placeholder="Partant pour un verre ou un club" />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button label="Publier ma dispo" onPress={publish} loading={busy} disabled={city.trim().length < 2} />
    </View>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink2, fontFamily: fonts.medium, fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
}

/** Une ligne de choix qui défile horizontalement : tout reste visible sans allonger l'écran. */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink2, fontFamily: fonts.medium, fontSize: 14 }}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}
