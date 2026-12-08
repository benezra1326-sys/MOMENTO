import { Pressable, Text, View, type ColorValue } from "react-native";
import { router, Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { colors, fonts } from "@/lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function icon(name: IconName, active: IconName) {
  function TabIcon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? active : name} color={color as string} size={size} />;
  }
  return TabIcon;
}

/**
 * Bouton central « + Moment » : un vrai bouton à part entière (et non une icône d'onglet),
 * pour qu'il réagisse partout où on appuie. L'icône d'onglet par défaut est trop petite
 * pour lui : le bouton débordait et l'appui ne passait pas sur iPhone.
 */
function CreateButton({ accessibilityState }: { accessibilityState?: { selected?: boolean } }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Pressable
        onPress={() => router.navigate("/creer")}
        hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel="Créer un Moment"
        accessibilityState={accessibilityState}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.cream, borderRadius: 14, paddingHorizontal: 14, height: 38, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
      >
        <Ionicons name="add" size={18} color={colors.night} />
        <Text style={{ fontFamily: fonts.display, fontSize: 14, color: colors.night }}>Moment</Text>
      </Pressable>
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
      <Tabs.Screen name="creer" options={{ title: "Créer un Moment", tabBarButton: (props) => <CreateButton accessibilityState={props.accessibilityState} />, tabBarItemStyle: { minWidth: 110 } }} />
      <Tabs.Screen name="activite" options={{ title: "Activité", tabBarIcon: icon("calendar-outline", "calendar") }} />
      <Tabs.Screen name="profil" options={{ title: "Profil", tabBarIcon: icon("person-circle-outline", "person-circle") }} />
    </Tabs>
  );
}
