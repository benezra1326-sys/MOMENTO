import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { api, errorText } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { pickAndUpload } from "@/lib/upload";
import { colors, fonts } from "@/lib/theme";
import { Avatar, Button, Field } from "@/components/ui";

export default function EditProfile() {
  const { me, refreshMe } = useAuth();
  const [name, setName] = useState(me?.name ?? "");
  const [bio, setBio] = useState(me?.bio ?? "");
  const [city, setCity] = useState(me?.city ?? "");
  const [interests, setInterests] = useState((me?.interests ?? []).join(", "));
  const [photoUrl, setPhotoUrl] = useState(me?.photoUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function photo() {
    try {
      const url = await pickAndUpload("avatar");
      if (url) setPhotoUrl(url);
    } catch (e) {
      setError(errorText(e));
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/me/profile", {
        method: "PATCH",
        body: {
          name,
          bio,
          city,
          photoUrl,
          // Le serveur remet ces réglages à leur valeur par défaut s'ils manquent : on renvoie les actuels.
          showPastMoments: me?.showPastMoments ?? true,
          autoplayVideos: me?.autoplayVideos ?? true,
          interests: interests.split(",").map((s) => s.trim()).filter((s) => s.length >= 2).slice(0, 10),
        },
      });
      await refreshMe();
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Pressable onPress={photo} accessibilityRole="button" accessibilityLabel="Changer ma photo" style={{ alignItems: "center", gap: 8 }}>
        <Avatar uri={photoUrl} name={name || "?"} size={96} />
        <Text style={{ color: colors.accent, fontFamily: fonts.semibold }}>Changer ma photo</Text>
      </Pressable>
      <Field label="Prénom" value={name} onChangeText={setName} maxLength={50} />
      <Field label="Bio" value={bio} onChangeText={setBio} multiline maxLength={300} />
      <Field label="Ville" value={city} onChangeText={setCity} maxLength={60} />
      <Field label="Centres d'intérêt (séparés par des virgules)" value={interests} onChangeText={setInterests} />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button label="Enregistrer" onPress={save} loading={busy} disabled={name.trim().length < 2} />
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}
