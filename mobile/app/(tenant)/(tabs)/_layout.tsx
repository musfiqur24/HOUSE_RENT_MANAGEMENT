import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";

export default function TenantTabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("tenant.tabs.home"), tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="invoices" options={{ title: t("tenant.tabs.invoices"), tabBarIcon: ({ color, size }) => <Ionicons name="receipt-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="payments" options={{ title: t("tenant.tabs.payments"), tabBarIcon: ({ color, size }) => <Ionicons name="card-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="notifications" options={{ title: t("tenant.tabs.notifications"), tabBarIcon: ({ color, size }) => <Ionicons name="notifications-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="more" options={{ title: t("tenant.tabs.more"), tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal" size={size} color={typeof color === "string" ? color : undefined} /> }} />
    </Tabs>
  );
}
