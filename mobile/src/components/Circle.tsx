import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { api, errorText } from "@/lib/api";
import type { Message, Souvenir } from "@/lib/types";
import { mediaUri } from "@/lib/config";
import { pickAndUpload } from "@/lib/upload";
import { timeAgo } from "@/lib/format";
import { colors, fonts, radius } from "@/lib/theme";
import { Avatar, Body, Button, Chip, Field } from "./ui";

/** Le cercle du Moment (hôte et participants confirmés) : discussion de groupe et souvenirs. */
export function Circle({ momentId }: { momentId: string }) {
  const [tab, setTab] = useState<"chat" | "souvenirs">("chat");
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip label="Discussion" active={tab === "chat"} onPress={() => setTab("chat")} />
        <Chip label="Souvenirs" active={tab === "souvenirs"} onPress={() => setTab("souvenirs")} />
      </View>
      {tab === "chat" ? <Chat momentId={momentId} /> : <Souvenirs momentId={momentId} />}
    </View>
  );
}

function Chat({ momentId }: { momentId: string }) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const last = useRef<string | null>(null);

  const poll = useCallback(async () => {
    try {
      const after = last.current ? `?after=${encodeURIComponent(last.current)}` : "";
      const fresh = await api<Message[]>(`/api/moments/${momentId}/messages${after}`);
      setMessages((prev) => {
        const all = [...(prev ?? []), ...fresh.filter((m) => !(prev ?? []).some((p) => p.id === m.id))];
        if (all.length) last.current = all[all.length - 1].createdAt;
        return all;
      });
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [momentId]);

  useEffect(() => {
    void poll();
    const t = setInterval(poll, 6000);
    return () => clearInterval(t);
  }, [poll]);

  async function send() {
    if (!body.trim()) return;
    setSending(true);
    try {
      await api(`/api/moments/${momentId}/messages`, { body: { body: body.trim() } });
      setBody("");
      await poll();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {messages && messages.length === 0 ? <Body muted>Pas encore de message. Dis bonjour au groupe.</Body> : null}
      {(messages ?? []).map((m) => (
        <View key={m.id} style={{ flexDirection: m.mine ? "row-reverse" : "row", gap: 8, alignItems: "flex-end" }}>
          {!m.mine ? <Avatar uri={m.author.photoUrl} name={m.author.name} size={28} /> : null}
          <View style={{ maxWidth: "78%", backgroundColor: m.mine ? colors.violet : colors.surface2, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 8 }}>
            {!m.mine ? <Text style={{ color: colors.accent, fontFamily: fonts.semibold, fontSize: 12 }}>{m.author.name}</Text> : null}
            <Text style={{ color: colors.cream, fontFamily: fonts.body, fontSize: 15 }}>{m.body}</Text>
            <Text style={{ color: m.mine ? "#e6defc" : colors.muted, fontFamily: fonts.body, fontSize: 11, marginTop: 2 }}>{timeAgo(m.createdAt)}</Text>
          </View>
        </View>
      ))}
      <Field label="Message" value={body} onChangeText={setBody} placeholder="Écris au groupe…" multiline />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <Button small label="Envoyer" onPress={send} loading={sending} disabled={!body.trim()} />
    </View>
  );
}

function Souvenirs({ momentId }: { momentId: string }) {
  const [items, setItems] = useState<Souvenir[] | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(await api<Souvenir[]>(`/api/moments/${momentId}/souvenirs`));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, [momentId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function add(withPhoto: boolean) {
    setBusy(true);
    setError(null);
    try {
      const url = withPhoto ? await pickAndUpload("cover") : null;
      if (withPhoto && !url) return;
      await api(`/api/moments/${momentId}/souvenirs`, { body: { body: body.trim(), mediaType: url ? "IMAGE" : "TEXT", mediaUrl: url } });
      setBody("");
      await load();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      {items && items.length === 0 ? <Body muted>Partage une photo ou un mot sur ce Moment.</Body> : null}
      {(items ?? []).map((s) => (
        <View key={s.id} style={{ backgroundColor: colors.surface, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: colors.border }}>
          {s.mediaType === "IMAGE" && s.mediaUrl ? <Image source={{ uri: mediaUri(s.mediaUrl)! }} style={{ height: 240 }} contentFit="cover" /> : null}
          <View style={{ padding: 12, gap: 6 }}>
            {s.body ? <Body>{s.body}</Body> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Avatar uri={s.author.photoUrl} name={s.author.name} size={22} />
              <Text style={{ color: colors.muted, fontFamily: fonts.body, fontSize: 12, flex: 1 }}>
                {s.author.name} · {timeAgo(s.createdAt)}
              </Text>
              {s.canDelete ? (
                <Pressable accessibilityRole="button" onPress={async () => { await api(`/api/moments/${momentId}/souvenirs/${s.id}`, { method: "DELETE" }).catch(() => undefined); await load(); }}>
                  <Text style={{ color: colors.danger, fontFamily: fonts.medium, fontSize: 12 }}>Supprimer</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      ))}
      <Field label="Un souvenir" value={body} onChangeText={setBody} multiline maxLength={500} />
      {error ? <Text style={{ color: colors.danger, fontFamily: fonts.body }}>{error}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button small label="Publier" onPress={() => add(false)} loading={busy} disabled={body.trim().length < 2} style={{ flex: 1 }} />
        <Button small variant="secondary" label="Avec une photo" onPress={() => add(true)} disabled={busy} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
