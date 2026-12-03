import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Stop } from "react-native-svg";
import { colors, fonts } from "@/lib/theme";
import { WORDMARK_PATH } from "./wordmark";

/** Viewbox du logo complet (kit de marque : upclose-logo-light.svg). */
const VB = { x: -2, y: 18, w: 378.3, h: 106 };
const VIEWBOX = `${VB.x} ${VB.y} ${VB.w} ${VB.h}`;
const SYMBOL = "translate(-23.342 15.344) scale(1.0857)";
const LEFT = "M28 20 V52 A22 22 0 0 0 41.76 72.40";
const RIGHT = "M72 20 V52 A22 22 0 0 1 58.24 72.40";

function Gradients() {
  return (
    <Defs>
      <LinearGradient id="kl" x1="0" y1="20" x2="0" y2="80" gradientUnits="userSpaceOnUse">
        <Stop offset="0" stopColor={colors.coral} />
        <Stop offset="1" stopColor={colors.magenta} />
      </LinearGradient>
      <LinearGradient id="kr" x1="0" y1="20" x2="0" y2="80" gradientUnits="userSpaceOnUse">
        <Stop offset="0" stopColor={colors.lilac} />
        <Stop offset="1" stopColor={colors.violet} />
      </LinearGradient>
    </Defs>
  );
}

function Stem({ side }: { side: "left" | "right" }) {
  return (
    <Path d={side === "left" ? LEFT : RIGHT} fill="none" stroke={side === "left" ? "url(#kl)" : "url(#kr)"} strokeWidth={13} strokeLinecap="round" />
  );
}

/** Logo complet statique (en-têtes). */
export function Logo({ width = 112, color = colors.cream }: { width?: number; color?: string }) {
  return (
    <Svg width={width} height={(width * VB.h) / VB.w} viewBox={VIEWBOX} accessibilityLabel="Upclose">
      <Gradients />
      <G transform={SYMBOL}>
        <Stem side="left" />
        <Stem side="right" />
      </G>
      <G transform="translate(65.88 100)">
        <Path d={WORDMARK_PATH} fill={color} />
      </G>
    </Svg>
  );
}

/** Symbole seul (U en deux traits). */
export function Symbol({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={(size * 69.4) / 61} viewBox="19.5 11.5 61 69.4">
      <Gradients />
      <Stem side="left" />
      <Stem side="right" />
    </Svg>
  );
}

/**
 * Animation d'ouverture : les deux traits corail et violet se rejoignent au centre, puis glissent à
 * leur place pendant que « pclose » et « On se retrouve en vrai. » apparaissent.
 * waiting : les traits respirent en attendant (chargement), le texte reste caché.
 */
export function AnimatedLogo({ width, waiting, onDone }: { width: number; waiting: boolean; onDone?: () => void }) {
  const unit = width / VB.w;
  const height = (width * VB.h) / VB.w;
  const shift = useRef(new Animated.Value(155)).current; // position du symbole, en unités du logo
  const stems = useRef(new Animated.Value(0)).current; // 0 = écartés, 1 = réunis
  const letters = useRef(new Animated.Value(0)).current;
  const tagline = useRef(new Animated.Value(0)).current;
  const loop = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (waiting) {
      shift.setValue(155);
      letters.setValue(0);
      tagline.setValue(0);
      stems.setValue(0);
      loop.current = Animated.loop(
        Animated.sequence([
          Animated.timing(stems, { toValue: 1, duration: 850, easing: Easing.bezier(0.2, 0.65, 0.35, 1), useNativeDriver: true }),
          Animated.timing(stems, { toValue: 0, duration: 850, easing: Easing.bezier(0.2, 0.65, 0.35, 1), useNativeDriver: true }),
        ]),
      );
      loop.current.start();
      return () => loop.current?.stop();
    }
    loop.current?.stop();
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        shift.setValue(0);
        stems.setValue(1);
        letters.setValue(1);
        tagline.setValue(1);
        onDone?.();
        return;
      }
      stems.setValue(0);
      Animated.parallel([
        Animated.timing(stems, { toValue: 1, duration: 420, easing: Easing.bezier(0.18, 0.72, 0.26, 1), useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(280),
          Animated.timing(shift, { toValue: 0, duration: 520, easing: Easing.bezier(0.2, 0.7, 0.16, 1), useNativeDriver: true }),
        ]),
        Animated.sequence([Animated.delay(410), Animated.timing(letters, { toValue: 1, duration: 330, useNativeDriver: true })]),
        Animated.sequence([Animated.delay(520), Animated.timing(tagline, { toValue: 1, duration: 280, useNativeDriver: true })]),
      ]).start(({ finished }) => finished && onDone?.());
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  const layer = (children: React.ReactNode) => (
    <Svg width={width} height={height} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
      <Gradients />
      {children}
    </Svg>
  );
  const stemStyle = (dir: 1 | -1) => ({
    transform: [
      { translateX: stems.interpolate({ inputRange: [0, 1], outputRange: [dir * 11 * unit, 0] }) },
      { translateY: stems.interpolate({ inputRange: [0, 1], outputRange: [waiting ? 0 : -4 * unit, 0] }) },
    ],
  });

  return (
    <View style={{ alignItems: "center", gap: 14 }} accessible accessibilityLabel="Upclose. On se retrouve en vrai.">
      <View style={{ width, height }}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: shift.interpolate({ inputRange: [0, 155], outputRange: [0, 155 * unit] }) }] }]}>
          <Animated.View style={[StyleSheet.absoluteFill, stemStyle(-1)]}>{layer(<G transform={SYMBOL}><Stem side="left" /></G>)}</Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, stemStyle(1)]}>{layer(<G transform={SYMBOL}><Stem side="right" /></G>)}</Animated.View>
        </Animated.View>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { opacity: letters, transform: [{ translateX: letters.interpolate({ inputRange: [0, 1], outputRange: [5 * unit, 0] }) }] },
          ]}
        >
          {layer(
            <G transform="translate(65.88 100)">
              <Path d={WORDMARK_PATH} fill={colors.cream} />
            </G>,
          )}
        </Animated.View>
      </View>
      <Animated.View style={{ opacity: tagline, transform: [{ translateY: tagline.interpolate({ inputRange: [0, 1], outputRange: [3, 0] }) }] }}>
        <Text style={styles.tagline}>On se retrouve en vrai.</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  tagline: { color: colors.cream, fontSize: 18, fontFamily: fonts.displayBold },
});
