import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { FlashList } from "@shopify/flash-list";
import { AppHeader } from "@/components/layout/AppHeader";
import { Badge, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { useInfinitePayments } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { PaymentDto } from "@/types/api";

export default function PaymentsTab() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const locale = i18n.language;
  const query = useInfinitePayments();
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <AppHeader
        title={t("tenant.payments.title")}
        right={
          <Pressable accessibilityRole="button" accessibilityLabel={t("tenant.payments.claim")} onPress={() => router.push("/(tenant)/pay" as never)} style={{ padding: 4 }}>
            <Ionicons name="add-circle-outline" size={24} color="#fff" />
          </Pressable>
        }
      />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        {query.isLoading ? (
          <View style={{ padding: 16, gap: 12 }}><Skeleton height={80} /><Skeleton height={80} /></View>
        ) : (
          <FlashList
            data={items}
            keyExtractor={(item: PaymentDto) => item.id}
            contentContainerStyle={{ padding: 16 }}
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            onEndReached={() => {
              if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
            }}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            ListEmptyComponent={<EmptyState title={t("tenant.payments.empty")} />}
            renderItem={({ item }) => (
              <View style={{ backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 16, padding: 14 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{formatMoney(item.amount, locale)}</Text>
                  <Badge label={t(`status.${item.status}`)} tone={statusTone(item.status)} />
                </View>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>
                  {t(`methods.${item.method}`)} · {formatDate(item.paidAt, locale)}{item.receiptNo ? ` · ${item.receiptNo}` : ""}
                </Text>
                {item.allocations.length > 0 && (
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>
                    {item.allocations.map((allocation) => allocation.period).filter(Boolean).join(", ")}
                  </Text>
                )}
                {item.creditAmount > 0 && <Text style={{ color: theme.colors.info, fontSize: 12, marginTop: 4 }}>{t("tenant.payments.credit")}: {formatMoney(item.creditAmount, locale)}</Text>}
                {item.status === "REJECTED" && item.note ? <Text style={{ color: theme.colors.danger, fontSize: 12, marginTop: 4 }}>{item.note}</Text> : null}
              </View>
            )}
          />
        )}
      </View>
    </>
  );
}
