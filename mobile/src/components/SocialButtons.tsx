import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/lib/auth";
import { errorText } from "@/lib/api";
import { appleAvailable, signInWithApple, signInWithProvider, type SessionReply } from "@/lib/social";
import { colors, fonts } from "@/lib/theme";
import { Button } from "./ui";

/** Boutons « Continuer avec Apple / Google / Facebook », en haut des écrans de connexion et d'inscription. */
export function SocialButtons() {
  const { openSession } = useAuth();
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void appleAvailable().then(setApple);
  }, []);

  async function run(name: string, fn: () => Promise<SessionReply | null>) {
    setBusy(name);
    setError(null);
    try {
      const reply = await fn();
      if (reply) await openSession(reply);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={999}
          style={{ height: 50 }}
          onPress={() => run("apple", signInWithApple)}
        />
      ) : null}
      <Button
        label="Continuer avec Google"
        variant="secondary"
        icon={<Ionicons name="logo-google" size={18} color={colors.ink} />}
        loading={busy === "google"}
        disabled={!!busy}
        onPress={() => run("google", () => signInWithProvider("google"))}
      />
      <Button
        label="Continuer avec Facebook"
        variant="secondary"
        icon={<Ionicons name="logo-facebook" size={18} color={colors.ink} />}
        loading={busy === "facebook"}
        disabled={!!busy}
        onPress={() => run("facebook", () => signInWithProvider("facebook"))}
      />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
    </View>
  );
}

/** Séparateur « ou ». */
export function OrDivider() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <Text style={{ color: colors.muted, fontFamily: fonts.body }}>ou</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}
