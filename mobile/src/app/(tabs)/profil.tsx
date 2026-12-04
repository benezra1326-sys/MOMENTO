import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { API_URL } from "@/lib/config";
import type { MyProfile, PublicProfile } from "@/lib/types";
import * as SecureStore from "expo-secure-store";
import * as Updates from "expo-updates";
import { colors, fonts, isLight, THEME_KEY } from "@/lib/theme";
import { ProfileView } from "@/components/ProfileView";
import { MyInvitations } from "@/components/Invitations";
import { Body, Button, Card, ErrorState, Loading } from "@/components/ui";

export default function Profile() {
  const { signOut, refreshMe } = useAuth();
  const [data, setData] = useState<{ me: MyProfile; profile: PublicProfile } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Position affichée tout de suite (avant la réponse du serveur) et blocage des appuis pendant l'envoi.
  const [adultShown, setAdultShown] = useState<boolean | null>(null);
  const [adultBusy, setAdultBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<{ me: MyProfile; profile: PublicProfile }>("/api/me/overview"));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function toggleAdult(enable: boolean) {
    if (adultBusy) return;
    const run = async () => {
      setAdultShown(enable);
      setAdultBusy(true);
      try {
        await api("/api/me/adult", { method: "PATCH", body: { enable, confirm18: enable, acceptRules: enable } });
        setData((d) => (d ? { ...d, me: { ...d.me, showAdult: enable } } : d));
        void refreshMe().catch(() => undefined);
      } catch (e) {
        Alert.alert("Espace 18+", errorText(e));
      } finally {
        setAdultShown(null);
        setAdultBusy(false);
      }
    };
    if (!enable) return void run();
    Alert.alert(
      "Afficher les Moments 18+",
      `${data?.me.ageKnown ? "Tu acceptes" : "Tu confirmes avoir 18 ans ou plus et acceptes"} les règles : consentement, respect, aucune photo explicite.`,
      [
        { text: "Annuler", style: "cancel" },
        { text: data?.me.ageKnown ? "J'accepte" : "Je confirme", onPress: () => void run() },
      ],
    );
  }

  function deleteAccount() {
    if (!data) return;
    Alert.alert("Supprimer mon compte", "Ton profil, tes Moments et tes messages seront supprimés. C'est définitif.", [
      { text: "Annuler", style: "cancel" },
      {
        text: "Supprimer",
        style: "destructive",
        onPress: async () => {
          try {
            await api("/api/me", { method: "DELETE", body: { confirmUsername: data.me.username } });
            await signOut();
          } catch (e) {
            Alert.alert("Suppression", errorText(e));
          }
        },
      },
    ]);
  }

  if (!data && error) return <ErrorState text={error} onRetry={load} />;
  if (!data) return <Loading />;
  const { me, profile } = data;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 22 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.coral} />}
      >
        <ProfileView
          p={profile}
          actions={<Button label="Modifier mon profil" variant="secondary" small onPress={() => router.push("/profil-modifier")} style={{ marginTop: 4 }} />}
        />
        {!me.verified ? (
          <Card>
            <Text style={st.cardTitle}>Certifie ton profil</Text>
            <Body muted style={{ fontSize: 14 }}>Obligatoire pour publier, rejoindre ou dire que tu es dispo. Une courte vidéo, 20 secondes.</Body>
            <Button label="Me certifier" small onPress={() => router.push("/certification")} />
          </Card>
        ) : null}
        <MyInvitations />
        <Card>
          <Text style={st.cardTitle}>{profile.tier === "black" ? "Tu es membre Upclose Black" : profile.tier === "plus" ? "Tu es membre Upclose+" : "Offre gratuite"}</Text>
          <Body muted style={{ fontSize: 14 }}>Les abonnements arrivent bientôt dans l'appli. Ton offre actuelle s'applique déjà ici.</Body>
        </Card>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={st.cardTitle}>Moments 18+</Text>
              <Body muted style={{ fontSize: 14 }}>Clubs et soirées, mélangés au feed. Tu peux les masquer.</Body>
            </View>
            {adultBusy ? <ActivityIndicator color={colors.lilac} /> : null}
            <Switch value={adultShown ?? me.showAdult} onValueChange={toggleAdult} disabled={adultBusy} trackColor={{ true: colors.lilac, false: colors.surface2 }} thumbColor={colors.cream} />
          </View>
        </Card>
        <Card>
          <Text style={st.cardTitle}>Apparence</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["sombre", "clair"] as const).map((t) => {
              const active = (t === "clair") === isLight;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => (active ? undefined : chooseTheme(t))}
                  style={({ pressed }) => [st.themeBtn, active && st.themeBtnOn, pressed && { transform: [{ scale: 0.97 }] }]}
                >
                  <Text style={[st.themeLabel, active && { color: colors.bg }]}>{t === "clair" ? "Clair" : "Sombre"}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
        <View style={{ gap: 4 }}>
          <Link label="Confidentialité" onPress={() => Linking.openURL(`${API_URL}/confidentialite`)} />
          <Link label="Se déconnecter" onPress={() => void signOut()} />
          <Link label="Supprimer mon compte" danger onPress={deleteAccount} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** Le thème est lu au lancement : on l'enregistre puis on relance l'appli. */
function chooseTheme(t: "clair" | "sombre") {
  try {
    SecureStore.setItem(THEME_KEY, t);
  } catch {
    return;
  }
  void Updates.reloadAsync().catch(() => Alert.alert("Apparence", "Ferme et rouvre l'appli pour voir le changement."));
}

function Link({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ paddingVertical: 12 }}>
      <Text style={{ color: danger ? colors.danger : colors.ink2, fontFamily: fonts.medium, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  cardTitle: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 },
  themeBtn: { flex: 1, alignItems: "center", paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  themeBtnOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  themeLabel: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 15 },
});
