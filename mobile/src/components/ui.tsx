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
  const fg = variant === "danger" ? colors.danger : variant === "ghost" ? colors.accent : colors.cream;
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
        variant === "secondary" && { borderWidth: 1, borderColor: colors.border },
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
    neutral: [colors.surface2, colors.ink2],
    coral: [colors.coral, colors.night],
    violet: [colors.violet, colors.cream],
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
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={[styles.center, { gap: 8, paddingVertical: 48 }]}>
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

export const styles = StyleSheet.create({
  eyebrow: { color: colors.accent, fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1, textTransform: "uppercase" },
  title: { color: colors.ink, fontFamily: fonts.display, fontSize: 30, lineHeight: 36 },
  h2: { color: colors.ink, fontFamily: fonts.display, fontSize: 21, lineHeight: 27 },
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
  button: { minHeight: 50, borderRadius: radius.pill, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonSmall: { minHeight: 40, paddingHorizontal: 14 },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16 },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { color: colors.ink2, fontFamily: fonts.medium, fontSize: 14 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
});
