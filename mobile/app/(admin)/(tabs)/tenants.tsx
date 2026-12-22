import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { FlashList } from "@shopify/flash-list";
import { AppHeader } from "@/components/layout/AppHeader";
import { Badge, EmptyState, Input, Skeleton, statusTone } from "@/components/ui/primitives";
import { useAdminTenants } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatMoney } from "@/lib/money";
import type { AdminTenant } from "@/features/admin/api";

export default function AdminTenantsTab() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const [q, setQ] = useState("");
  const query = useAdminTenants({ q: q || undefined });
  const items = query.data?.items ?? [];

  return (
    <>
      <AppHeader title={t("admin.tenants.title")} />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <View style={{ padding: 12 }}>
          <Input placeholder={t("admin.tenants.search")} value={q} onChangeText={setQ} returnKeyType="search" />
        </View>
        {query.isLoading ? (
          <View style={{ padding: 16, gap: 10 }}><Skeleton height={64} /><Skeleton height={64} /></View>
        ) : (
          <FlashList
            data={items}
            keyExtractor={(item: AdminTenant) => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            ListEmptyComponent={<EmptyState title={t("admin.tenants.empty")} />}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" onPress={() => router.push(`/(admin)/tenants/${item.id}` as never)} style={{ backgroundColor: theme.colors.card, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, padding: 12 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>{item.tenant}</Text>
                  <Badge label={t(`status.${item.status}`)} tone={statusTone(item.status)} />
                </View>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>{item.building} · {item.unit} · {formatMoney(item.monthlyRent, i18n.language)}</Text>
              </Pressable>
            )}
          />
        )}
      </View>
    </>
  );
}
