import { Pressable } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/lib/theme";

/** Retour visible sur tous les écrans, y compris les fenêtres modales (sans bouton natif sur iPhone). */
export function BackButton({ icon = "chevron-back", onPress }: { icon?: "chevron-back" | "close"; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon === "close" ? "Fermer" : "Retour"}
      hitSlop={12}
      onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))}
      style={({ pressed }) => ({
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface2,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={22} color={colors.ink} />
    </Pressable>
  );
}
