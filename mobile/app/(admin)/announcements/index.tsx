import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { useAdminAnnouncements } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDateTime } from "@/lib/dates";

export default function AdminAnnouncements() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useAdminAnnouncements();

  return (
    <>
      <AppHeader
        title={t("admin.more.announcements")}
        back
        right={
          <Pressable accessibilityRole="button" accessibilityLabel={t("admin.more.announcements")} onPress={() => router.push("/(admin)/announcements/new" as never)} style={{ padding: 4 }}>
            <Ionicons name="add-circle-outline" size={24} color="#fff" />
          </Pressable>
        }
      />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <Skeleton height={100} /> : !query.data?.items.length ? <EmptyState title={t("tenant.announcements.empty")} /> : query.data.items.map((announcement) => (
          <Card key={announcement.id}>
            <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{i18n.language === "bn" ? announcement.titleBn || announcement.titleEn : announcement.titleEn}</Text>
            <Text style={{ color: theme.colors.textMuted, fontSize: 11, marginTop: 2 }}>{formatDateTime(announcement.publishAt, i18n.language)}</Text>
            <Text numberOfLines={3} style={{ color: theme.colors.textMuted, marginTop: 6 }}>{i18n.language === "bn" ? announcement.bodyBn || announcement.bodyEn : announcement.bodyEn}</Text>
            {announcement.sendSms ? <View style={{ marginTop: 6 }}><Badge label="SMS" tone="amber" /></View> : null}
          </Card>
        ))}
      </Screen>
    </>
  );
}
