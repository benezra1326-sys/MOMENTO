import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { api, errorText } from "@/lib/api";
import { handleCertification } from "@/lib/certification";
import { useAuth } from "@/lib/auth";
import { slots, visibleCategories } from "@/lib/catalog";
import { deviceTimeZone, formatDayLabel, localDate } from "@/lib/format";
import { colors, fonts } from "@/lib/theme";
import { Body, Button, Chip, Field } from "@/components/ui";

/** « Je suis dispo » : un jour, un créneau, une ville, des envies. */
export default function NewDispo() {
  const { me } = useAuth();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => localDate(new Date(Date.now() + i * 86400000))), []);
  const [date, setDate] = useState(days[0]);
  const [slot, setSlot] = useState<string>("evening");
  const [city, setCity] = useState(me?.city ?? "");
  const [area, setArea] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/availabilities", { body: { date, slot, city, area, categories: cats, note, timezone: deviceTimeZone() } });
      router.back();
    } catch (e) {
      if (!handleCertification(e)) setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
      <Body muted>Les membres de ta ville voient que tu es libre et peuvent te proposer un Moment. Jamais d'adresse, seulement la ville et le quartier.</Body>
      <Section label="Quand">
        {days.map((d) => (
          <Chip key={d} label={formatDayLabel(d)} active={date === d} onPress={() => setDate(d)} />
        ))}
      </Section>
      <Section label="Créneau">
        {slots.map((s) => (
          <Chip key={s.id} label={s.label} active={slot === s.id} onPress={() => setSlot(s.id)} />
        ))}
      </Section>
      <Field label="Ville" value={city} onChangeText={setCity} />
      <Field label="Quartier (facultatif)" value={area} onChangeText={setArea} />
      <Section label="Envies (4 maximum)">
        {visibleCategories(!!me?.showAdult).map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            active={cats.includes(c.id)}
            onPress={() => setCats((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : x.length < 4 ? [...x, c.id] : x))}
          />
        ))}
      </Section>
      <Field label="Un mot (facultatif)" value={note} onChangeText={setNote} maxLength={200} multiline />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button label="Publier ma dispo" onPress={submit} loading={busy} disabled={city.trim().length < 2} />
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink2, fontFamily: fonts.medium, fontSize: 14 }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
    </View>
  );
}
