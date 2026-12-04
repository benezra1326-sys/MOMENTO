import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import { useAuth } from "@/lib/auth";
import type { Availability, Draft } from "@/lib/types";
import { visibilities, visibleCategories } from "@/lib/catalog";
import { deviceTimeZone, formatDayLabel, localDate } from "@/lib/format";
import { mediaUri } from "@/lib/config";
import { pickAndUpload } from "@/lib/upload";
import { colors, fonts, textThemes } from "@/lib/theme";
import { Body, Button, Card, Chip, Field, Tile } from "@/components/ui";
import { useStamp } from "@/components/Stamp";
import { categoryEmoji, momentSuggestions } from "@/lib/fun";
import { BackButton } from "@/components/BackButton";
import { isMeaningfulTitle, TITLE_HELP } from "@/lib/rules";
import { categoryLabel } from "@/lib/catalog";

const EXAMPLES = ["Apéro sur un rooftop vendredi 20 h, 6 personnes", "Dîner à Puente Romano samedi soir", "Brunch dimanche 11 h"];
const TIMES = ["09:00", "11:00", "13:00", "17:00", "19:00", "20:00", "21:00", "22:00", "23:00"];
const CAPACITIES = [2, 4, 6, 8, 10, 15, 20];

/**
 * Créer : le formulaire est là tout de suite, tout sur un écran, avec des choix en un appui.
 * L'assistant reste en option : une phrase remplit le formulaire, qu'on ajuste avant de publier.
 */
export default function Create() {
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [version, setVersion] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { dispo: dispoId } = useLocalSearchParams<{ dispo?: string }>();
  const [invitee, setInvitee] = useState<Availability | null>(null);

  // « Inviter » depuis une dispo : on pré-remplit le jour, l'heure, la ville et l'envie de la personne.
  useEffect(() => {
    if (!dispoId) return;
    let live = true;
    api<Availability>(`/api/availabilities/${dispoId}`)
      .then((a) => {
        if (!live || a.isMine) return;
        setInvitee(a);
        setDraft({ ...emptyDraft(), category: a.categories[0] ?? "drinks", city: a.city, area: a.area, date: a.date, time: a.slot === "day" ? "18:00" : a.startTime, capacity: 2 });
        setVersion((v) => v + 1);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [dispoId]);

  async function ask() {
    setBusy(true);
    setError(null);
    try {
      const d = await api<Draft>("/api/ai/draft", { body: { text, kind: "moment" } });
      setDraft(d);
      setVersion((v) => v + 1);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setInvitee(null);
    if (dispoId) router.setParams({ dispo: undefined });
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
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="create-outline" size={16} color={colors.coral} />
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
          {invitee ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.lilac, borderRadius: 18, padding: 12, transform: [{ rotate: "-1deg" }] }}>
              <Text style={{ fontSize: 26 }}>💌</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.night, fontFamily: fonts.display, fontSize: 17 }}>Pour {invitee.person.name.split(" ")[0]}</Text>
                <Text style={{ color: colors.night, fontFamily: fonts.semibold, fontSize: 13 }}>Dispo {formatDayLabel(invitee.date)}, {invitee.startTime}–{invitee.endTime}. Ton invitation part dès la publication.</Text>
              </View>
            </View>
          ) : null}
          <MomentDraft key={`m${version}`} draft={draft} invitee={invitee} onDone={reset} />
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

function MomentDraft({ draft, invitee, onDone }: { draft: Draft; invitee: Availability | null; onDone: () => void }) {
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
  const [step, setStep] = useState(1);
  const [picked, setPicked] = useState<{ lat: number; lng: number } | null>(null);
  const [stamp, showStamp] = useStamp();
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
          lat: picked?.lat ?? null,
          lng: picked?.lng ?? null,
          startsAtLocal: `${f.date}T${f.time}`,
          timezone: deviceTimeZone(),
          capacity: Number(f.capacity) || 1,
          visibility: f.visibility,
          publish: true,
        },
      });
      if (invitee) {
        await api(`/api/moments/${out.id}/invitations`, { body: { username: invitee.person.username, message: `J'ai vu ta dispo (${formatDayLabel(invitee.date)}, ${invitee.startTime}–${invitee.endTime}) : ça te dit ?`, availabilityId: invitee.id } }).catch(() => undefined);
      }
      showStamp(invitee ? "Invitation envoyée !" : "C'est publié !", invitee ? `${invitee.person.name.split(" ")[0]} va recevoir ton Moment` : "Ton Moment est en ligne");
      setTimeout(() => {
        onDone();
        router.push(`/moment/${out.id}`);
      }, 1400);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  /** Ce qui bloque l'étape en cours, en clair (pas de Moment « MMM » sans lieu). */
  function stepProblem(n: number): string | null {
    if (n === 1 && !isMeaningfulTitle(f.title)) return TITLE_HELP;
    if (n === 2) {
      if (!/^\d{2}:\d{2}$/.test(f.time)) return "Indique une heure, par exemple 20:00.";
      if (new Date(`${f.date}T${f.time}`).getTime() <= Date.now()) return "Choisis un jour et une heure à venir.";
      if (f.city.trim().length < 2) return "Indique une ville.";
      if (!f.placeName.trim() && !f.area.trim()) return "Indique un lieu ou au moins un quartier.";
    }
    return null;
  }
  function next() {
    const problem = stepProblem(step);
    setError(problem);
    if (!problem) setStep(step + 1);
  }

  const ideas = momentSuggestions(f.title, f.category);
  return (
    <View style={{ gap: 16 }}>
      {draft.engine === "claude" ? <Body muted>Formulaire rempli par l'assistant. Ajuste si besoin, puis publie.</Body> : null}
      <View style={{ flexDirection: "row", gap: 6 }}>
        {[1, 2, 3].map((n) => (
          <Pressable key={n} accessibilityRole="button" accessibilityLabel={`Étape ${n}`} onPress={() => (n < step ? setStep(n) : n === step + 1 ? next() : undefined)} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: n <= step ? colors.coral : colors.surface2 }} />
        ))}
      </View>
      {step === 1 ? (
        <>
          <StepTitle>Qu'est-ce qu'on fait ?</StepTitle>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {visibleCategories(!!me?.showAdult).map((c) => (
              <Tile key={c.id} emoji={categoryEmoji[c.id] ?? "✨"} label={c.label} active={f.category === c.id} onPress={() => set("category")(c.id)} />
            ))}
          </View>
          <Field label="Titre" value={f.title} onChangeText={set("title")} maxLength={80} placeholder="Apéro rooftop, dîner, club…" />
          {ideas.length ? (
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.muted, fontFamily: fonts.semibold, fontSize: 12 }}>{f.title.trim() ? "Ça te dit ?" : "Idées de Moments"}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {ideas.map((idea) => (
                  <Chip key={idea.title} label={`${categoryEmoji[idea.category] ?? "✨"} ${idea.title}`} onPress={() => setF((x) => ({ ...x, title: idea.title, category: idea.category }))} />
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}
      {step === 2 ? (
        <>
          <StepTitle>Quand et où ?</StepTitle>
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
              <Field label="Lieu" value={f.placeName} onChangeText={(x) => { setPicked(null); setF((p) => ({ ...p, placeName: x })); }} placeholder="Nobu, Pangea…" />
            </View>
          </View>
          <PlaceSuggestions query={picked ? "" : f.placeName} city={f.city} onPick={(pl) => { setPicked({ lat: pl.lat, lng: pl.lng }); setF((p) => ({ ...p, placeName: pl.name, area: pl.area || p.area })); }} />
          {picked ? <Text style={{ color: colors.coral, fontFamily: fonts.semibold, fontSize: 12.5 }}>📍 Lieu trouvé sur la carte</Text> : null}
        </>
      ) : null}
      {step === 3 ? (
        <>
          <StepTitle>Les derniers détails</StepTitle>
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
                <Ionicons name="image-outline" size={22} color={colors.coral} />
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
        </>
      ) : null}
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      {step < 3 ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          {step > 1 ? <Button label="Retour" variant="secondary" style={{ flex: 1 }} onPress={() => { setError(null); setStep(step - 1); }} /> : null}
          <Button label="Suivant" style={{ flex: 2 }} onPress={next} />
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label="Retour" variant="secondary" style={{ flex: 1 }} onPress={() => setStep(2)} />
          <View style={{ flex: 2 }}>
                  <Button label="Publier le Moment" onPress={publish} loading={busy} disabled={uploading || !!stepProblem(1) || !!stepProblem(2)} />
          </View>
        </View>
      )}
      {stamp}
    </View>
  );
}

function StepTitle({ children }: { children: string }) {
  return <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 26, letterSpacing: -0.6 }}>{children}</Text>;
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

type PlaceHit = { id: string; name: string; label: string; area: string; city: string; lat: number; lng: number };

/** Lieux réels proposés pendant la saisie (OpenStreetMap) : un appui remplit le lieu et le point exact. */
function PlaceSuggestions({ query, city, onPick }: { query: string; city: string; onPick: (p: PlaceHit) => void }) {
  const [hits, setHits] = useState<PlaceHit[]>([]);
  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    const h = setTimeout(() => {
      api<PlaceHit[]>(`/api/places?q=${encodeURIComponent(query)}&city=${encodeURIComponent(city)}`)
        .then(setHits)
        .catch(() => setHits([]));
    }, 300);
    return () => clearTimeout(h);
  }, [query, city]);
  if (!hits.length) return null;
  return (
    <View style={{ backgroundColor: colors.paper, borderRadius: 18, overflow: "hidden" }}>
      {hits.map((p) => (
        <Pressable key={p.id} accessibilityRole="button" onPress={() => onPick(p)} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, backgroundColor: pressed ? colors.paper2 : "transparent" })}>
          <Text style={{ color: colors.night, fontFamily: fonts.bold, fontSize: 14.5 }} numberOfLines={1}>📍 {p.name}</Text>
          {p.label ? <Text style={{ color: colors.paperMuted, fontFamily: fonts.body, fontSize: 12.5 }} numberOfLines={1}>{p.label}</Text> : null}
        </Pressable>
      ))}
    </View>
  );
}
