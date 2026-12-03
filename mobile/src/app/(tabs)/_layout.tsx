import { Text, View, type ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function icon(name: IconName, active: IconName) {
  function TabIcon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? active : name} color={color as string} size={size} />;
  }
  return TabIcon;
}

/** Bouton central : un vrai objet crème, penché, « + Moment » (on comprend qu'on crée un Moment). */
function CreateIcon() {
  return (
    <View style={{ marginTop: -6, flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: colors.cream, borderRadius: 14, paddingHorizontal: 10, height: 38, transform: [{ rotate: "-3deg" }], shadowColor: colors.coral, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 1, shadowRadius: 0, elevation: 4 }}>
      <Ionicons name="add" size={18} color={colors.night} />
      <Text style={{ fontFamily: fonts.display, fontSize: 14, color: colors.night }}>Moment</Text>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.cream,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: "#170f1f", borderTopWidth: 0 },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Feed", tabBarIcon: icon("home-outline", "home") }} />
      <Tabs.Screen name="dispos" options={{ title: "Dispos", tabBarIcon: icon("hand-left-outline", "hand-left") }} />
      <Tabs.Screen name="creer" options={{ title: "Créer un Moment", tabBarIcon: CreateIcon, tabBarLabel: () => null, tabBarAccessibilityLabel: "Créer un Moment", tabBarItemStyle: { minWidth: 96 } }} />
      <Tabs.Screen name="activite" options={{ title: "Activité", tabBarIcon: icon("calendar-outline", "calendar") }} />
      <Tabs.Screen name="profil" options={{ title: "Profil", tabBarIcon: icon("person-circle-outline", "person-circle") }} />
    </Tabs>
  );
}
