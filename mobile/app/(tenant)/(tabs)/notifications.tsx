import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { FlashList } from "@shopify/flash-list";
import { AppHeader } from "@/components/layout/AppHeader";
import { EmptyState, Skeleton } from "@/components/ui/primitives";
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications } from "@/features/notifications/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDateTime } from "@/lib/dates";
import { mapWebLinkToMobileRoute } from "@/lib/deepLinking";
import type { NotificationDto } from "@/types/api";

export default function NotificationsTab() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();
  const items = query.data?.items ?? [];

  const open = (item: NotificationDto) => {
    if (!item.isRead) markRead.mutate(item._id);
    const route = item.link ? mapWebLinkToMobileRoute(item.link) : null;
    if (route) router.push(route as never);
  };

  return (
    <>
      <AppHeader title={t("tenant.notifications.title")} />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 16 }}>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
            {query.data?.unread ? t("tenant.notifications.unread", { count: query.data.unread }) : ""}
          </Text>
          {query.data?.unread ? (
            <Pressable accessibilityRole="button" onPress={() => markAll.mutate()}>
              <Text style={{ color: theme.colors.primary, fontWeight: "600", fontSize: 13 }}>{t("common.markAllRead")}</Text>
            </Pressable>
          ) : null}
        </View>
        {query.isLoading ? (
          <View style={{ padding: 16, gap: 12 }}><Skeleton height={70} /><Skeleton height={70} /></View>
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
                onPress={() => open(item)}
                style={{
                  backgroundColor: item.isRead ? theme.colors.card : theme.colors.primarySoft,
                  borderColor: theme.colors.border,
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 12,
                }}
              >
                <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 5, backgroundColor: item.isRead ? theme.colors.border : theme.colors.primary }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.colors.text, fontWeight: "600" }}>{item.title}</Text>
                    {item.body ? <Text style={{ color: theme.colors.textMuted, fontSize: 13, marginTop: 2 }}>{item.body}</Text> : null}
                    <Text style={{ color: theme.colors.textFaint, fontSize: 11, marginTop: 4 }}>{formatDateTime(item.createdAt, i18n.language)}</Text>
                  </View>
                </View>
              </Pressable>
            )}
          />
        )}
      </View>
    </>
  );
}
