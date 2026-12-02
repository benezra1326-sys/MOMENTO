import { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { api, errorText } from "@/lib/api";
import type { FeedPage, MomentCard as Card } from "@/lib/types";
import { whenFilters } from "@/lib/catalog";
import { colors } from "@/lib/theme";
import { Logo } from "@/components/Logo";
import { MomentCard } from "@/components/MomentCard";
import { Button, Chip, Empty, ErrorState, Loading } from "@/components/ui";

/** Feed : les invitations (Moments) près de toi. Filtres simples : quand, comme sur le site. */
export default function Feed() {
  const [when, setWhen] = useState<string | null>(null);
  const [items, setItems] = useState<Card[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(false);

  const query = useCallback(
    (c?: string | null) => {
      const p = new URLSearchParams();
      if (when) p.set("when", when);
      if (c) p.set("cursor", c);
      return `/api/moments${p.size ? `?${p}` : ""}`;
    },
    [when],
  );

  const load = useCallback(
    async (mode: "initial" | "refresh") => {
      if (mode === "refresh") setRefreshing(true);
      else setState("loading");
      try {
        const page = await api<FeedPage>(query());
        setItems(page.items);
        setCursor(page.nextCursor);
        setState("ready");
      } catch (e) {
        setError(errorText(e));
        setState("error");
      } finally {
        setRefreshing(false);
      }
    },
    [query],
  );

  useEffect(() => {
    void load("initial");
  }, [load]);

  async function loadMore() {
    if (!cursor || more) return;
    setMore(true);
    try {
      const page = await api<FeedPage>(query(cursor));
      setItems((prev) => [...prev, ...page.items.filter((m) => !prev.some((p) => p.id === m.id))]);
      setCursor(page.nextCursor);
    } catch {
      // On réessaiera au prochain défilement.
    } finally {
      setMore(false);
    }
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 14 }}>
        <Logo width={104} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {whenFilters.map((f) => (
            <Chip key={f.id} label={f.label} active={when === f.id} onPress={() => setWhen(when === f.id ? null : f.id)} />
          ))}
        </ScrollView>
      </View>
      {state === "loading" ? (
        <Loading />
      ) : state === "error" ? (
        <ErrorState text={error} onRetry={() => load("initial")} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <MomentCard m={item} />}
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load("refresh")} tintColor={colors.accent} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListEmptyComponent={
            <Empty
              title="Rien pour l'instant"
              text={when ? "Aucun Moment sur ce créneau. Essaie un autre jour." : "Lance le premier Moment près de chez toi."}
              action={<Button label="Créer un Moment" small onPress={() => router.push("/creer")} />}
            />
          }
          ListFooterComponent={more ? <Loading /> : undefined}
        />
      )}
    </SafeAreaView>
  );
}
