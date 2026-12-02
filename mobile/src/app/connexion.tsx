import { useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link } from "expo-router";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { colors, fonts } from "@/lib/theme";
import { Logo } from "@/components/Logo";
import { Body, Button, Field } from "@/components/ui";
import { OrDivider, SocialButtons } from "@/components/SocialButtons";

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: "center", gap: 28 }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "center", gap: 12 }}>
            <Logo width={190} />
            <Text style={{ color: colors.ink2, fontFamily: "Fraunces_400Regular", fontSize: 18 }}>On se retrouve en vrai.</Text>
          </View>
          <SocialButtons />
          <OrDivider />
          <View style={{ gap: 16 }}>
            <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" />
            <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" onSubmitEditing={submit} />
            {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
            <Button label="Se connecter" onPress={submit} loading={busy} disabled={!email || !password} />
            <Button label="Mot de passe oublié ?" variant="ghost" small onPress={() => Linking.openURL(`${API_URL}/mot-de-passe-oublie`)} />
          </View>
          <View style={{ alignItems: "center", gap: 8 }}>
            <Body muted>Pas encore de compte ?</Body>
            <Link href="/inscription" asChild>
              <Button label="Créer mon compte" variant="secondary" style={{ alignSelf: "stretch" }} />
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
