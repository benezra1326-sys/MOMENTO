import { useEffect, useState } from "react";
import { Animated, StyleSheet, useWindowDimensions, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold } from "@expo-google-fonts/instrument-sans";
import { AuthProvider, useAuth } from "@/lib/auth";
import { colors, fonts, isLight } from "@/lib/theme";
import { AnimatedLogo } from "@/components/Logo";
import { BackButton } from "@/components/BackButton";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold, InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold });
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style={isLight ? "dark" : "light"} />
        <Gate ready={fontsLoaded} />
        <Opening ready={fontsLoaded} />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** La navigation attend la vérification de session : un lien profond ouvert à froid garde sa destination. */
function Gate({ ready }: { ready: boolean }) {
  const { status } = useAuth();
  return ready && status !== "loading" ? <Navigator /> : null;
}

function Navigator() {
  const { status, me } = useAuth();
  // Lancement sur invitation : un compte en liste d'attente ne voit que sa demande d'entrée (et la vérification).
  const waiting = status === "signedIn" && me?.member === false;
  const signedIn = status === "signedIn" && !waiting;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fonts.semibold },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: colors.bg },
        headerBackVisible: false,
        headerLeft: () => <BackButton />,
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="moment/[id]" options={{ title: "" }} />
        <Stack.Screen name="noter/[id]" options={{ title: "Noter", presentation: "modal", headerLeft: () => <BackButton icon="close" /> }} />
        <Stack.Screen name="u/[username]" options={{ title: "" }} />
        <Stack.Screen name="dispo-nouvelle" options={{ title: "Je suis dispo", presentation: "modal", headerLeft: () => <BackButton icon="close" /> }} />
        <Stack.Screen name="profil-modifier" options={{ title: "Modifier mon profil", presentation: "modal", headerLeft: () => <BackButton icon="close" /> }} />
      </Stack.Protected>
      <Stack.Protected guard={waiting}>
        <Stack.Screen name="attente" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn || waiting}>
        <Stack.Screen name="certification" options={{ title: "Certification" }} />
      </Stack.Protected>
      <Stack.Protected guard={status === "signedOut"}>
        <Stack.Screen name="connexion" options={{ headerShown: false }} />
        <Stack.Screen name="inscription" options={{ title: "Rejoindre Upclose" }} />
      </Stack.Protected>
      <Stack.Screen name="auth" options={{ headerShown: false }} />
    </Stack>
  );
}

/**
 * Écran d'ouverture : l'animation du logo. Les traits respirent tant que la session se vérifie,
 * puis se rejoignent ; l'écran s'efface ensuite sur l'appli.
 */
function Opening({ ready }: { ready: boolean }) {
  const { status } = useAuth();
  const { width } = useWindowDimensions();
  const [opacity] = useState(() => new Animated.Value(1));
  const [gone, setGone] = useState(false);
  const waiting = !ready || status === "loading";

  useEffect(() => {
    // L'écran natif (fond encre) laisse place à l'animation dès le premier rendu.
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  if (gone) return null;
  return (
    <Animated.View pointerEvents={waiting ? "auto" : "none"} style={[StyleSheet.absoluteFill, styles.opening, { opacity }]}>
      <View>
        <AnimatedLogo
          width={Math.min(width * 0.62, 340)}
          waiting={waiting}
          onDone={() => {
            Animated.timing(opacity, { toValue: 0, duration: 380, delay: 500, useNativeDriver: true }).start(() => setGone(true));
          }}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  opening: { backgroundColor: colors.bg, alignItems: "center", justifyContent: "center" },
});
