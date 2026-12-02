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
import { Body, Button, Card, Chip, Field, Title } from "@/components/ui";

const EXAMPLES = ["Apéro sur un rooftop vendredi soir, 6 personnes", "Je suis libre samedi après-midi pour une expo", "Brunch dimanche à 11 h dans le Marais"];

/** Créer : une phrase, l'assistant prépare le brouillon, on relit, on publie. */
export default function Create() {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<"auto" | "moment" | "availability">("auto");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setBusy(true);
    setError(null);
    try {
      setDraft(await api<Draft>("/api/ai/draft", { body: { text, kind } }));
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Title eyebrow="Assistant">Créer</Title>
          {!draft ? (
            <>
              <Body>Dis en une phrase ce que tu as envie de faire. Je prépare le Moment ou ta dispo, tu relis avant de publier.</Body>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Chip label="Je devine" active={kind === "auto"} onPress={() => setKind("auto")} />
                <Chip label="Un Moment" active={kind === "moment"} onPress={() => setKind("moment")} />
                <Chip label="Une dispo" active={kind === "availability"} onPress={() => setKind("availability")} />
              </View>
              <Field label="Ton envie" value={text} onChangeText={setText} multiline maxLength={600} placeholder={EXAMPLES[0]} />
              <View style={{ gap: 8 }}>
                {EXAMPLES.map((e) => (
                  <Pressable key={e} onPress={() => setText(e)} accessibilityRole="button">
                    <Text style={{ color: colors.accent, fontFamily: fonts.body, fontSize: 14 }}>« {e} »</Text>
                  </Pressable>
                ))}
              </View>
              {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
              <Button label="Préparer le brouillon" onPress={ask} loading={busy} disabled={text.trim().length < 4} icon={<Ionicons name="sparkles" size={18} color={colors.cream} />} />
              <Button label="Remplir moi-même" variant="secondary" onPress={() => setDraft(emptyDraft())} />
            </>
          ) : draft.kind === "availability" ? (
            <DispoDraft draft={draft} onBack={() => setDraft(null)} />
          ) : (
            <MomentDraft draft={draft} onBack={() => setDraft(null)} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function emptyDraft(): Draft {
  return { kind: "moment", title: "", description: "", category: "drinks", city: "", area: "", date: null, time: null, slot: null, capacity: 6, vibeTags: [], note: "", engine: "rules" };
}

function nextDays(n = 14) {
  return Array.from({ length: n }, (_, i) => localDate(new Date(Date.now() + i * 86400000)));
}

function MomentDraft({ draft, onBack }: { draft: Draft; onBack: () => void }) {
  const { me } = useAuth();
  const days = nextDays();
  const [f, setF] = useState({
    title: draft.title,
    description: draft.description,
    category: draft.category || "other",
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
          title: f.title,
          description: f.description,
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
      router.push(`/moment/${out.id}`);
      onBack();
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 16 }}>
      {draft.engine === "claude" ? <Body muted>Brouillon préparé par l'assistant. Relis et ajuste.</Body> : null}
      <Pressable onPress={addPhoto} accessibilityRole="button" accessibilityLabel="Ajouter une photo">
        {cover ? (
          <Image source={{ uri: mediaUri(cover)! }} style={{ height: 220, borderRadius: 20 }} contentFit="cover" />
        ) : (
          <Card style={{ alignItems: "center", paddingVertical: 28 }}>
            <Ionicons name="image-outline" size={28} color={colors.accent} />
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
              style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: g[0], borderWidth: f.textTheme === id ? 3 : 0, borderColor: colors.cream }}
            />
          ))}
        </View>
      ) : null}
      <Field label="Titre" value={f.title} onChangeText={set("title")} maxLength={80} />
      <Field label="L'ambiance" value={f.description} onChangeText={set("description")} multiline maxLength={2000} />
      <Group label="Catégorie">
        {visibleCategories(!!me?.showAdult).map((c) => (
          <Chip key={c.id} label={c.label} active={f.category === c.id} onPress={() => set("category")(c.id)} />
        ))}
      </Group>
      <Group label="Jour">
        {days.map((d) => (
          <Chip key={d} label={formatDayLabel(d)} active={f.date === d} onPress={() => set("date")(d)} />
        ))}
      </Group>
      <Field label="Heure (HH:MM)" value={f.time} onChangeText={set("time")} keyboardType="numbers-and-punctuation" maxLength={5} />
      <Field label="Ville" value={f.city} onChangeText={set("city")} />
      <Field label="Quartier" value={f.area} onChangeText={set("area")} />
      <Field label="Lieu (facultatif)" value={f.placeName} onChangeText={set("placeName")} />
      <Field label="Places" value={f.capacity} onChangeText={set("capacity")} keyboardType="number-pad" maxLength={3} />
      <Group label="Qui peut venir">
        {visibilities.map((v) => (
          <Chip key={v.id} label={v.label} active={f.visibility === v.id} onPress={() => set("visibility")(v.id)} />
        ))}
      </Group>
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button label="Publier le Moment" onPress={publish} loading={busy} disabled={uploading} />
      <Button label="Recommencer" variant="ghost" onPress={onBack} />
    </View>
  );
}

function DispoDraft({ draft, onBack }: { draft: Draft; onBack: () => void }) {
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
      onBack();
      router.push("/dispos");
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 16 }}>
      <Body>Ta dispo, prête à publier :</Body>
      <Group label="Quand">
        {days.map((d) => (
          <Chip key={d} label={formatDayLabel(d)} active={date === d} onPress={() => setDate(d)} />
        ))}
      </Group>
      <Group label="Créneau">
        {slots.map((s) => (
          <Chip key={s.id} label={s.label} active={slot === s.id} onPress={() => setSlot(s.id)} />
        ))}
      </Group>
      <Field label="Ville" value={city} onChangeText={setCity} />
      <Field label="Un mot" value={note} onChangeText={setNote} multiline maxLength={200} />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button label="Publier ma dispo" onPress={publish} loading={busy} />
      <Button label="Recommencer" variant="ghost" onPress={onBack} />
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
