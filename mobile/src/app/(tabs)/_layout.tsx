import type { ColorValue } from "react-native";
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

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.cream,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Feed", tabBarIcon: icon("home-outline", "home") }} />
      <Tabs.Screen name="dispos" options={{ title: "Dispos", tabBarIcon: icon("hand-left-outline", "hand-left") }} />
      <Tabs.Screen name="creer" options={{ title: "Créer", tabBarIcon: icon("add-circle-outline", "add-circle") }} />
      <Tabs.Screen name="activite" options={{ title: "Activité", tabBarIcon: icon("calendar-outline", "calendar") }} />
      <Tabs.Screen name="profil" options={{ title: "Profil", tabBarIcon: icon("person-circle-outline", "person-circle") }} />
    </Tabs>
  );
}
