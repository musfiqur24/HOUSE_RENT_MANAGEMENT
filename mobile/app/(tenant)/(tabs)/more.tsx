import { Alert, Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card } from "@/components/ui/primitives";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useLogout, useLogoutAll } from "@/features/auth/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";

export default function MoreTab() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const logout = useLogout();
  const logoutAll = useLogoutAll();

  const confirmLogout = () =>
    Alert.alert(t("common.logout"), t("tenant.profile.logout"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.logout"),
        style: "destructive",
        onPress: () => logout.mutate(undefined, { onSettled: () => router.replace("/(auth)/login" as never) }),
      },
    ]);

  return (
    <>
      <AppHeader title={t("tenant.tabs.more")} />
      <Screen>
        <Card style={{ padding: 0 }}>
          <Row icon="document-text-outline" label={t("tenant.statement.title")} onPress={() => router.push("/(tenant)/statement" as never)} />
          <Row icon="business-outline" label={t("tenant.apartment.title")} onPress={() => router.push("/(tenant)/apartment" as never)} />
          <Row icon="person-outline" label={t("tenant.profile.title")} onPress={() => router.push("/(tenant)/profile" as never)} />
          <Row icon="megaphone-outline" label={t("tenant.announcements.title")} onPress={() => router.push("/(tenant)/announcements" as never)} />
          <Row icon="notifications-outline" label={t("tenant.notifications.title")} onPress={() => router.push("/(tenant)/(tabs)/notifications" as never)} />
          <Row icon="construct-outline" label={t("tenant.maintenance.title")} onPress={() => router.push("/(tenant)/maintenance" as never)} />
          <Row icon="folder-outline" label={t("tenant.documents.title")} onPress={() => router.push("/(tenant)/documents" as never)} />
          <Row icon="help-circle-outline" label={t("tenant.help.title")} onPress={() => router.push("/(tenant)/help" as never)} />
        </Card>

        <Card>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginBottom: spacing.sm }}>{t("common.language")}</Text>
          <LanguageSwitcher />
        </Card>

        <Card style={{ padding: 0 }}>
          <Row icon="log-out-outline" label={t("tenant.profile.logout")} danger onPress={confirmLogout} />
          <Row
            icon="trash-outline"
            label={t("tenant.profile.logoutAll")}
            danger
            onPress={() =>
              Alert.alert(t("tenant.profile.logoutAll"), t("tenant.profile.logoutAll"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("common.confirm"), style: "destructive", onPress: () => logoutAll.mutate(undefined, { onSettled: () => router.replace("/(auth)/login" as never) }) },
              ])
            }
          />
        </Card>
      </Screen>
    </>
  );
}

function Row({ icon, label, onPress, danger }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderBottomWidth: 1, borderBottomColor: theme.colors.border, minHeight: 52 }}>
      <Ionicons name={icon} size={20} color={danger ? theme.colors.danger : theme.colors.primary} />
      <Text style={{ color: danger ? theme.colors.danger : theme.colors.text, flex: 1 }}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textFaint} />
    </Pressable>
  );
}
