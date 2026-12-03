import { useCallback, useState } from "react";
import { Alert, Share, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { api, errorText } from "@/lib/api";
import { colors, fonts } from "@/lib/theme";
import { Body, Button, Card } from "./ui";

type Inv = { id: string; code: string; url: string; note: string; usedBy: { name: string; username: string } | null };
type Data = { unlimited: boolean; total: number | null; remaining: number | null; frozen: boolean; invitations: Inv[] };

const MESSAGE = "Je t'invite sur Upclose : des Moments à vivre en vrai, avec des gens sur la même longueur d'onde. Le lien ne sert qu'une fois.";

/** « Mes invitations » : 3 liens personnels à usage unique. */
export function MyInvitations() {
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setD(await api<Data>("/api/me/parrainage"));
    } catch {
      setD(null);
    }
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));
  if (!d) return null;

  const share = (inv: Inv) => Share.share({ message: `${MESSAGE} ${inv.url}` }).catch(() => undefined);
  async function create() {
    setBusy(true);
    try {
      const inv = await api<Inv>("/api/me/parrainage", { body: {} });
      await load();
      await share(inv);
    } catch (e) {
      Alert.alert("Invitations", errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const canCreate = !d.frozen && (d.unlimited || (d.remaining ?? 0) > 0);

  return (
    <Card>
      <Text style={{ color: colors.ink, fontFamily: fonts.semibold, fontSize: 16 }}>
        Mes invitations{d.unlimited ? "" : ` · ${d.remaining} sur ${d.total}`}
      </Text>
      <Body muted style={{ fontSize: 14 }}>
        {d.frozen
          ? "Tes invitations sont en pause pour le moment. Elles reviennent quand tout va bien avec tes Moments et tes invités."
          : "Upclose s'ouvre sur invitation pour garder la confiance. Invite des gens que tu connais vraiment : tu réponds de tes invités."}
      </Body>
      {canCreate ? <Button label="Inviter quelqu'un" small loading={busy} onPress={create} /> : null}
      {d.invitations.map((i) => (
        <View key={i.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 6 }}>
          <Text style={{ flex: 1, color: colors.ink2, fontFamily: fonts.body }}>{i.usedBy ? `${i.usedBy.name} a rejoint Upclose` : `Lien ${i.code}`}</Text>
          {!i.usedBy ? <Button label="Partager" variant="secondary" small onPress={() => void share(i)} /> : null}
        </View>
      ))}
    </Card>
  );
}
