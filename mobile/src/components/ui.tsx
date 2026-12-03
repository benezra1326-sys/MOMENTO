import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { colors, fonts, radius } from "@/lib/theme";
import { mediaUri } from "@/lib/config";

export function Title({ children, eyebrow }: { children: ReactNode; eyebrow?: string }) {
  return (
    <View style={{ gap: 2 }}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.title}>{children}</Text>
    </View>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <Text style={styles.h2}>{children}</Text>;
}

export function Body({ children, muted, style, numberOfLines }: { children: ReactNode; muted?: boolean; style?: object; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.body, muted && { color: colors.muted }, style]}>
      {children}
    </Text>
  );
}

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
};

export function Button({ label, onPress, variant = "primary", loading, disabled, icon, style, small }: ButtonProps) {
  const bg = variant === "primary" ? colors.primary : variant === "danger" ? colors.dangerSoft : variant === "secondary" ? colors.surface2 : "transparent";
  const fg = variant === "danger" ? colors.danger : variant === "ghost" ? colors.coral : colors.cream;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text style={[styles.buttonText, small && { fontSize: 14 }, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.cream, borderColor: colors.cream }]}
    >
      <Text style={[styles.chipText, active && { color: colors.night }]}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, tone = "neutral" }: { label: string; tone?: "neutral" | "coral" | "violet" | "gold" | "success" }) {
  const map = {
    neutral: [colors.paper, colors.night],
    coral: [colors.coral, colors.night],
    violet: [colors.lilac, colors.night],
    gold: ["#2b2414", colors.gold],
    success: [colors.successSoft, colors.success],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string | null }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: "top" }]} {...props} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Avatar({ uri, name, size = 36 }: { uri: string | null | undefined; name: string; size?: number }) {
  const src = mediaUri(uri);
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return src ? (
    <Image source={{ uri: src }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surface2 }} contentFit="cover" accessibilityLabel={name} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.violet, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: colors.cream, fontFamily: fonts.semibold, fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.coral} />
    </View>
  );
}

export function Empty({ title, text, action, emoji = "🌙" }: { title: string; text?: string; action?: ReactNode; emoji?: string }) {
  return (
    <View style={[styles.center, { gap: 8, paddingVertical: 48 }]}>
      <View style={[styles.iconTile, { marginBottom: 6 }]}>
        <Text style={{ fontSize: 26 }}>{emoji}</Text>
      </View>
      <Text style={[styles.h2, { textAlign: "center" }]}>{title}</Text>
      {text ? <Body muted style={{ textAlign: "center" }}>{text}</Body> : null}
      {action}
    </View>
  );
}

export function ErrorState({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <View style={[styles.center, { gap: 12, paddingVertical: 48 }]}>
      <Body muted style={{ textAlign: "center" }}>{text}</Body>
      {onRetry ? <Button label="Réessayer" variant="secondary" small onPress={onRetry} /> : null}
    </View>
  );
}

const stickerTones = { coral: colors.coral, lilac: colors.lilac, paper: colors.paper, primary: colors.primary } as const;

/** Titre de section en autocollant penché, comme sur le site (agenda des dispos). */
export function Sticker({ children, tone = "coral", tilt = -2 }: { children: ReactNode; tone?: keyof typeof stickerTones; tilt?: number }) {
  return (
    <View style={{ alignSelf: "flex-start", backgroundColor: stickerTones[tone], borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5, transform: [{ rotate: `${tilt}deg` }] }}>
      <Text style={{ color: tone === "primary" ? colors.cream : colors.night, fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.3 }}>{children}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  iconTile: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.coral, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-6deg" }] },
  eyebrow: { color: colors.coral, fontFamily: fonts.bold, fontSize: 14 },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 32, lineHeight: 34, letterSpacing: -0.8 },
  h2: { color: colors.ink, fontFamily: fonts.display, fontSize: 22, lineHeight: 26, letterSpacing: -0.4 },
  body: { color: colors.ink2, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  label: { color: colors.ink2, fontFamily: fonts.medium, fontSize: 14 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.ink,
    fontFamily: fonts.body,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  error: { color: colors.danger, fontFamily: fonts.body, fontSize: 13 },
  button: { minHeight: 50, borderRadius: 16, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonSmall: { minHeight: 40, paddingHorizontal: 14 },
  buttonText: { fontFamily: fonts.bold, fontSize: 16 },
  chip: { borderRadius: 12, backgroundColor: colors.surface2, paddingHorizontal: 14, paddingVertical: 9 },
  chipText: { color: colors.ink2, fontFamily: fonts.semibold, fontSize: 14 },
  badge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start", transform: [{ rotate: "-4deg" }] },
  badgeText: { fontFamily: fonts.display, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
});

/** Gros choix en un appui : un emoji, un libellé, et un détail facultatif. */
export function Tile({ emoji, label, detail, active, tint = colors.paper, onPress, width = "31%" }: { emoji: string; label: string; detail?: string; active?: boolean; tint?: string; onPress: () => void; width?: `${number}%` }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width, minHeight: 76, borderRadius: 18, padding: 11, justifyContent: "space-between", gap: 6, backgroundColor: active ? tint : colors.surface2, transform: [{ scale: pressed ? 0.95 : 1 }] })}
    >
      <Text style={{ fontSize: 24 }}>{emoji}</Text>
      <View>
        <Text style={{ color: active ? colors.night : colors.ink, fontFamily: fonts.bold, fontSize: 13.5, lineHeight: 16 }}>{label}</Text>
        {detail ? <Text style={{ color: active ? colors.night : colors.muted, opacity: active ? 0.6 : 1, fontFamily: fonts.semibold, fontSize: 11.5 }}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}
