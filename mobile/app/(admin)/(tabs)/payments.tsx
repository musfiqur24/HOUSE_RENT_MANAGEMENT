import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { FlashList } from "@shopify/flash-list";
import { AppHeader } from "@/components/layout/AppHeader";
import { Badge, EmptyState, Skeleton, statusTone } from "@/components/ui/primitives";
import { useAdminPayments } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { AdminPayment } from "@/features/admin/api";

const FILTERS = [undefined, "PENDING_CONFIRMATION", "CONFIRMED", "REJECTED"] as const;

export default function AdminPaymentsTab() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const [status, setStatus] = useState<string | undefined>(undefined);
  const query = useAdminPayments({ status });
  const items = query.data?.items ?? [];

  return (
    <>
      <AppHeader
        title={t("admin.payments.title")}
        right={
          <Pressable accessibilityRole="button" accessibilityLabel={t("admin.payments.record")} onPress={() => router.push("/(admin)/payments/new" as never)} style={{ padding: 4 }}>
            <Ionicons name="add-circle-outline" size={24} color="#fff" />
          </Pressable>
        }
      />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={{ flexDirection: "row", gap: 6, padding: 12, flexWrap: "wrap" }}>
          {FILTERS.map((value) => (
            <Pressable key={value || "all"} accessibilityRole="button" onPress={() => setStatus(value)} style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: status === value ? theme.colors.primary : theme.colors.card, borderWidth: 1, borderColor: theme.colors.border }}>
              <Text style={{ color: status === value ? "#fff" : theme.colors.text, fontSize: 11 }}>{value ? t(`status.${value}`) : t("common.all")}</Text>
            </Pressable>
          ))}
        </View>
        {query.isLoading ? (
          <View style={{ padding: 16, gap: 10 }}><Skeleton height={70} /><Skeleton height={70} /></View>
        ) : (
          <FlashList
            data={items}
            keyExtractor={(item: AdminPayment) => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            ListEmptyComponent={<EmptyState title={t("admin.payments.empty")} />}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => router.push(`/(admin)/payments/${item.id}` as never)} style={{ backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>{item.tenant} · {item.unit}</Text>
                  <Badge label={t(`status.${item.status}`)} tone={statusTone(item.status)} />
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{formatDate(item.paidAt, i18n.language)} · {t(`methods.${item.method}`)}</Text>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{formatMoney(item.amount, i18n.language)}</Text>
                </View>
              </Pressable>
            )}
          />
        )}
      </View>
    </>
  );
}
