import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import { useAuth } from "@/lib/auth";
import { slots, visibleCategories } from "@/lib/catalog";
import { deviceTimeZone, formatDayLabel, localDate } from "@/lib/format";
import { categoryEmoji, slotEmoji } from "@/lib/fun";
import { colors, fonts } from "@/lib/theme";
import { Body, Button, Chip, Field, Tile } from "@/components/ui";
import { useStamp } from "@/components/Stamp";

/** « Je suis dispo » en trois petites questions : quand, envie de quoi, où. */
export default function NewDispo() {
  const { me } = useAuth();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => localDate(new Date(Date.now() + i * 86400000))), []);
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(days[0]);
  const [slot, setSlot] = useState<string>("evening");
  const [city, setCity] = useState(me?.city ?? "");
  const [area, setArea] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stamp, showStamp] = useStamp();

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/availabilities", { body: { date, slot, city, area, categories: cats, note, timezone: deviceTimeZone() } });
      showStamp("C'est noté !", "On peut t'inviter");
      setTimeout(() => router.back(), 1600);
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: 6 }}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: n <= step ? colors.lilac : colors.surface2 }} />
          ))}
        </View>

        {step === 1 ? (
          <>
            <Title>Quand es-tu libre ?</Title>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {days.map((d) => (
                <Chip key={d} label={formatDayLabel(d)} active={date === d} onPress={() => setDate(d)} />
              ))}
            </ScrollView>
            <Grid>
              {slots.map((s) => (
                <Tile
                  key={s.id}
                  width="48%"
                  emoji={slotEmoji[s.id] ?? "🕒"}
                  label={s.label}
                  detail={`${s.start}–${s.end}`}
                  active={slot === s.id}
                  onPress={() => {
                    setSlot(s.id);
                    setStep(2);
                  }}
                />
              ))}
            </Grid>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Title>Envie de quoi ?</Title>
            <Body muted>Jusqu'à 4 envies, ou aucune si tout te va.</Body>
            <Grid>
              {visibleCategories(!!me?.showAdult)
                .filter((c) => c.id !== "other")
                .map((c) => (
                  <Tile
                    key={c.id}
                    emoji={categoryEmoji[c.id] ?? "✨"}
                    label={c.label}
                    tint={colors.lilac}
                    active={cats.includes(c.id)}
                    onPress={() => setCats((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : x.length < 4 ? [...x, c.id] : x))}
                  />
                ))}
            </Grid>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Title>Où ça ?</Title>
            <Field label="Ville" value={city} onChangeText={setCity} />
            <Field label="Quartier (facultatif)" value={area} onChangeText={setArea} />
            <Field label="Un mot (facultatif)" value={note} onChangeText={setNote} maxLength={200} multiline placeholder="Partant(e) pour un apéro ou une expo" />
            <Body muted>Jamais d'adresse : seuls la ville et le quartier sont affichés.</Body>
          </>
        ) : null}

        {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Button label={step > 1 ? "Retour" : "Annuler"} variant="secondary" style={{ flex: 1 }} onPress={() => (step > 1 ? setStep(step - 1) : router.back())} />
          {step < 3 ? (
            <Button label={step === 2 && cats.length === 0 ? "Tout me va" : "Suivant"} style={{ flex: 2 }} onPress={() => setStep(step + 1)} />
          ) : (
            <Button label="Je suis dispo" style={{ flex: 2 }} onPress={submit} loading={busy} disabled={city.trim().length < 2} />
          )}
        </View>
        <View style={{ height: 24 }} />
      </ScrollView>
      {stamp}
    </View>
  );
}

function Title({ children }: { children: string }) {
  return <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.8 }}>{children}</Text>;
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>;
}
