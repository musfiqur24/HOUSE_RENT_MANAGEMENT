import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { FlashList } from "@shopify/flash-list";
import { AppHeader } from "@/components/layout/AppHeader";
import { Badge, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { useInfiniteInvoices } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { InvoiceDto } from "@/types/api";

export default function InvoicesTab() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const locale = i18n.language;
  const query = useInfiniteInvoices();
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <AppHeader title={t("tenant.invoices.title")} />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        {query.isLoading ? (
          <View style={{ padding: 16, gap: 12 }}>
            <Skeleton height={84} />
            <Skeleton height={84} />
            <Skeleton height={84} />
          </View>
        ) : (
          <FlashList
            data={items}
            keyExtractor={(item: InvoiceDto) => item.id}
            contentContainerStyle={{ padding: 16 }}
            onRefresh={() => void query.refetch()}
            refreshing={query.isRefetching}
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
            }}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            ListEmptyComponent={<EmptyState title={t("tenant.invoices.empty")} />}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(`/(tenant)/invoices/${item.id}` as never)}
                style={{ backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 16, padding: 14 }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{formatMonth(item.period, locale)}</Text>
                  <Badge label={t(`status.${item.status}`)} tone={statusTone(item.status)} />
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 8 }}>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.due")}: {formatDate(item.dueDate, locale)}</Text>
                  <Text style={{ color: theme.colors.text, fontWeight: "600" }}>{formatMoney(item.total, locale)}</Text>
                </View>
                {item.balance > 0 && (
                  <Text style={{ color: theme.colors.danger, fontSize: 12, marginTop: 4 }}>
                    {t("common.balance")}: {formatMoney(item.balance, locale)}
                  </Text>
                )}
              </Pressable>
            )}
          />
        )}
      </View>
    </>
  );
}
