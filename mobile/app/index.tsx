import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuthStore } from "@/lib/auth";

export default function Index() {
  const { status, user } = useAuthStore();
  if (status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (status !== "signedIn" || !user) return <Redirect href="/(auth)/login" />;
  if (user.mustChangePassword) return <Redirect href="/(auth)/change-password" />;
  return <Redirect href={user.role === "TENANT" ? "/(tenant)/(tabs)" : "/(admin)/(tabs)"} />;
}
