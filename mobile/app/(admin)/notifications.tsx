import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "@/features/notifications/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDateTime } from "@/lib/dates";
import { mapWebLinkToMobileRoute } from "@/lib/deepLinking";
import type { NotificationDto } from "@/types/api";

export default function AdminNotifications() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const items = query.data?.items ?? [];

  return (
    <>
      <AppHeader title={t("admin.more.notifications")} back />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        {query.data?.unread ? (
          <Pressable accessibilityRole="button" onPress={() => markAll.mutate()} style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            <Text style={{ color: theme.colors.primary, fontWeight: "600" }}>{t("common.markAllRead")}</Text>
          </Pressable>
        ) : null}
        {query.isLoading ? (
          <View style={{ padding: 16, gap: 10 }}><Skeleton height={64} /><Skeleton height={64} /></View>
        ) : (
          <FlashList
            data={items}
            keyExtractor={(item: NotificationDto) => item._id}
            contentContainerStyle={{ padding: 16 }}
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            ListEmptyComponent={<EmptyState title={t("tenant.notifications.empty")} />}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (!item.isRead) markRead.mutate(item._id);
                  const route = item.link ? mapWebLinkToMobileRoute(item.link) : null;
                  if (route) router.push(route as never);
                }}
                style={{ borderWidth: 1, borderColor: theme.colors.border, backgroundColor: item.isRead ? theme.colors.card : theme.colors.primarySoft, borderRadius: 14, padding: 12 }}
              >
                <Text style={{ color: theme.colors.text, fontWeight: "600" }}>{item.title}</Text>
                {item.body ? <Text style={{ color: theme.colors.textMuted, fontSize: 13, marginTop: 2 }}>{item.body}</Text> : null}
                <Text style={{ color: theme.colors.textFaint, fontSize: 11, marginTop: 4 }}>{formatDateTime(item.createdAt, i18n.language)}</Text>
              </Pressable>
            )}
          />
        )}
      </View>
    </>
  );
}
