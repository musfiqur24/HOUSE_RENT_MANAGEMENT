import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";

export default function AdminTabsLayout() {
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
      <Tabs.Screen name="index" options={{ title: t("admin.tabs.home"), tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="payments" options={{ title: t("admin.tabs.payments"), tabBarIcon: ({ color, size }) => <Ionicons name="card-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="tenants" options={{ title: t("admin.tabs.tenants"), tabBarIcon: ({ color, size }) => <Ionicons name="people-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="reports" options={{ title: t("admin.tabs.reports"), tabBarIcon: ({ color, size }) => <Ionicons name="bar-chart-outline" size={size} color={typeof color === "string" ? color : undefined} /> }} />
      <Tabs.Screen name="more" options={{ title: t("admin.tabs.more"), tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal" size={size} color={typeof color === "string" ? color : undefined} /> }} />
    </Tabs>
  );
}
