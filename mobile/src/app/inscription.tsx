import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/auth";
import { ApiError, errorText } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";
import { Body, Button, Field } from "@/components/ui";
import { OrDivider, SocialButtons } from "@/components/SocialButtons";

export default function SignUp() {
  const { signUp } = useAuth();
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", city: "", inviteCode: "" });
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await signUp({ ...form, username: form.username.trim().toLowerCase(), email: form.email.trim() });
    } catch (e) {
      if (e instanceof ApiError && e.details) setFieldErrors(e.details);
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Body muted>Upclose s'ouvre sur invitation, pour garder la confiance. Tu as un code ? Entre-le ici. Sinon, laisse vide : ta demande part sur la liste d'attente.</Body>
        <Field label="Code d'invitation (si tu en as un)" value={form.inviteCode} onChangeText={set("inviteCode")} placeholder="K7M2QX9P" autoCapitalize="characters" autoCorrect={false} error={fieldErrors.inviteCode} />
        <SocialButtons />
        <OrDivider />
        <Field label="Prénom" value={form.name} onChangeText={set("name")} autoComplete="given-name" error={fieldErrors.name} />
        <Field label="Pseudo" value={form.username} onChangeText={set("username")} autoCapitalize="none" autoCorrect={false} error={fieldErrors.username} />
        <Field label="E-mail" value={form.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={fieldErrors.email} />
        <Field label="Mot de passe (8 caractères minimum)" value={form.password} onChangeText={set("password")} secureTextEntry autoComplete="new-password" error={fieldErrors.password} />
        <Field label="Ville" value={form.city} onChangeText={set("city")} placeholder="Paris" error={fieldErrors.city} />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: adult }} onPress={() => setAdult(!adult)} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <Ionicons name={adult ? "checkbox" : "square-outline"} size={24} color={adult ? colors.coral : colors.muted} />
          <Text style={{ color: colors.ink2, fontFamily: fonts.body, flex: 1 }}>J'ai 18 ans ou plus.</Text>
        </Pressable>
        {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
        <Button label={form.inviteCode.trim() ? "Créer mon compte" : "Demander une invitation"} onPress={submit} loading={busy} disabled={!adult || !form.name || !form.username || !form.email || form.password.length < 8} />
        <View style={{ height: 24 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
