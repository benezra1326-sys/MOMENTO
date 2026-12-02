import { Alert, Pressable, ScrollView } from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useApi } from "@/lib/useApi";
import { api, errorText } from "@/lib/api";
import type { PublicProfile } from "@/lib/types";
import { colors } from "@/lib/theme";
import { ProfileView } from "@/components/ProfileView";
import { ErrorState, Loading } from "@/components/ui";

export default function Member() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { data, error, loading, reload } = useApi<PublicProfile>(`/api/users/${encodeURIComponent(username)}`);
  if (loading) return <Loading />;
  if (!data) return <ErrorState text={error ?? "Profil introuvable."} onRetry={reload} />;
  const p = data;

  function safety() {
    Alert.alert(p.name, undefined, [
      {
        text: "Signaler ce profil",
        onPress: () =>
          void api("/api/reports", { body: { targetUsername: p.username, reason: "inappropriate", details: "Signalé depuis l'appli" } })
            .then(() => Alert.alert("Merci", "L'équipe va regarder ce profil."))
            .catch((e) => Alert.alert("Signalement", errorText(e))),
      },
      {
        text: `Bloquer ${p.name}`,
        style: "destructive",
        onPress: () =>
          void api("/api/blocks", { body: { username: p.username } })
            .then(() => router.back())
            .catch((e) => Alert.alert("Blocage", errorText(e))),
      },
      { text: "Fermer", style: "cancel" },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48 }}>
      <Stack.Screen
        options={{
          title: p.name,
          headerRight: p.isSelf
            ? undefined
            : () => (
                <Pressable accessibilityRole="button" accessibilityLabel="Signaler ou bloquer" onPress={safety} hitSlop={12}>
                  <Ionicons name="ellipsis-horizontal" size={22} color={colors.ink} />
                </Pressable>
              ),
        }}
      />
      <ProfileView p={p} />
    </ScrollView>
  );
}
