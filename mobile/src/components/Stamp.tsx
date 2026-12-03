import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, StyleSheet, Text } from "react-native";
import * as Haptics from "expo-haptics";
import { colors, fonts } from "@/lib/theme";

/** Tampon « C'est noté ! » posé en travers de l'écran après une demande ou une place confirmée. */
export function useStamp() {
  const [stamp, setStamp] = useState<{ title: string; text?: string; key: number } | null>(null);
  const show = useCallback((title: string, text?: string) => {
    setStamp({ title, text, key: Date.now() });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, []);
  const node = stamp ? <StampView key={stamp.key} title={stamp.title} text={stamp.text} onDone={() => setStamp(null)} /> : null;
  return [node, show] as const;
}

function StampView({ title, text, onDone }: { title: string; text?: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(v, { toValue: 1, useNativeDriver: true, friction: 5, tension: 120 }),
      Animated.delay(1700),
      Animated.timing(v, { toValue: 2, duration: 300, useNativeDriver: true }),
    ]).start(onDone);
  }, [v, onDone]);
  const scale = v.interpolate({ inputRange: [0, 1, 2], outputRange: [2.2, 1, 1] });
  const opacity = v.interpolate({ inputRange: [0, 0.3, 1, 2], outputRange: [0, 1, 1, 0] });
  return (
    <Animated.View pointerEvents="none" style={[s.stamp, { opacity, transform: [{ rotate: "-12deg" }, { scale }] }]} accessibilityLiveRegion="polite">
      <Text style={s.title}>{title}</Text>
      {text ? <Text style={s.text}>{text}</Text> : null}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  stamp: { position: "absolute", alignSelf: "center", top: "38%", zIndex: 50, borderWidth: 4, borderColor: colors.primary, backgroundColor: "rgba(250,246,240,0.96)", borderRadius: 16, paddingHorizontal: 20, paddingVertical: 12, alignItems: "center" },
  title: { color: colors.primary, fontFamily: fonts.display, fontSize: 28 },
  text: { color: colors.night, fontFamily: fonts.semibold, fontSize: 13, marginTop: 4 },
});
