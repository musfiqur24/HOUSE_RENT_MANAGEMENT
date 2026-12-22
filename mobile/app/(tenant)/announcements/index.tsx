import { Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { useAnnouncements } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDateTime } from "@/lib/dates";

export default function AnnouncementsScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useAnnouncements();

  return (
    <>
      <AppHeader title={t("tenant.announcements.title")} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <Skeleton height={100} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : !query.data?.length ? <EmptyState title={t("tenant.announcements.empty")} /> : query.data.map((announcement) => (
          <Pressable key={announcement.id} accessibilityRole="button" onPress={() => router.push(`/(tenant)/announcements/${announcement.id}` as never)}>
            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{announcement.title}</Text>
              <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 2 }}>{formatDateTime(announcement.publishAt, i18n.language)}</Text>
              <Text numberOfLines={3} style={{ color: theme.colors.textMuted, marginTop: 6 }}>{announcement.body}</Text>
            </Card>
          </Pressable>
        ))}
      </Screen>
    </>
  );
}
