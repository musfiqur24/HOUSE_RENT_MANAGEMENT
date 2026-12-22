import { Alert, Linking, Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card } from "@/components/ui/primitives";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useLogout } from "@/features/auth/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { env } from "@/lib/env";

export default function AdminMore() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const logout = useLogout();

  return (
    <>
      <AppHeader title={t("admin.more.title")} />
      <Screen>
        <Card style={{ padding: 0 }}>
          <Row icon="business-outline" label={t("admin.tabs.tenants")} onPress={() => router.push("/(admin)/apartments" as never)} />
          <Row icon="megaphone-outline" label={t("admin.more.announcements")} onPress={() => router.push("/(admin)/announcements" as never)} />
          <Row icon="notifications-outline" label={t("admin.more.notifications")} onPress={() => router.push("/(admin)/notifications" as never)} />
          <Row icon="globe-outline" label={t("admin.more.openWeb")} onPress={() => void Linking.openURL(env.appUrl)} />
        </Card>
        <Card>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginBottom: 8 }}>{t("common.language")}</Text>
          <LanguageSwitcher />
        </Card>
        <Card style={{ padding: 0 }}>
          <Row
            icon="log-out-outline"
            label={t("admin.more.logout")}
            danger
            onPress={() =>
              Alert.alert(t("common.logout"), t("admin.more.logout"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("common.logout"), style: "destructive", onPress: () => logout.mutate(undefined, { onSettled: () => router.replace("/(auth)/login" as never) }) },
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
