import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "@/lib/auth";
import { useNotifications } from "./hooks";

/** Bell with unread badge; opens the role's notifications screen. */
export function NotificationBellButton() {
  const router = useRouter();
  const role = useAuthStore((state) => state.user?.role);
  const { data } = useNotifications();
  const unread = data?.unread ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ""}`}
      hitSlop={8}
      onPress={() => router.push(role === "TENANT" ? "/(tenant)/(tabs)/notifications" : "/(admin)/notifications")}
      style={{ padding: 4 }}
    >
      <Ionicons name="notifications-outline" size={22} color="#fff" />
      {unread > 0 ? (
        <View style={{ position: "absolute", right: -2, top: -2, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: "#f59e0b", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
          <Text style={{ fontSize: 9, fontWeight: "800", color: "#451a03" }}>{unread > 99 ? "99+" : unread}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
