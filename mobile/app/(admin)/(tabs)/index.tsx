import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { useAdminBuildings, useAdminDashboard } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export default function AdminHome() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const [buildingId, setBuildingId] = useState("");
  const buildings = useAdminBuildings();
  const dashboard = useAdminDashboard({ buildingId: buildingId || undefined });
  const data = dashboard.data;
  const money = (value: number) => formatMoney(value, i18n.language);

  return (
    <>
      <AppHeader title={t("admin.dashboard.title")} />
      <Screen refreshing={dashboard.isRefetching} onRefresh={() => void dashboard.refetch()}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label={t("common.all")} active={!buildingId} onPress={() => setBuildingId("")} />
          {(buildings.data || []).map((building) => (
            <Chip key={building.id} label={building.name} active={buildingId === building.id} onPress={() => setBuildingId(building.id)} />
          ))}
        </ScrollView>

        {dashboard.isLoading ? <><Skeleton height={90} /><Skeleton height={160} /></> : dashboard.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{dashboard.error.message}</Text></Card>
        ) : data ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Kpi label={t("admin.dashboard.expected")} value={money(data.kpis.expected)} />
              <Kpi label={t("admin.dashboard.collected")} value={money(data.kpis.collected)} />
              <Kpi label={t("admin.dashboard.outstanding")} value={money(data.kpis.outstanding)} danger />
              <Kpi label={t("admin.dashboard.rate")} value={`${data.kpis.collectionRate}%`} />
              <Kpi label={t("admin.dashboard.occupancy")} value={`${data.kpis.occupancy}%`} />
              <Kpi label={t("admin.dashboard.vacant")} value={String(data.kpis.vacant)} />
              <Kpi label={t("admin.dashboard.arrears")} value={String(data.kpis.tenantsWithArrears)} />
              <Kpi label={t("admin.dashboard.credit")} value={money(data.kpis.creditHeld)} />
            </View>

            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 10 }}>{t("admin.dashboard.collected")}</Text>
              <MiniBars data={data.monthly.slice(-6)} />
            </Card>

            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("admin.dashboard.pending")}</Text>
              {data.pendingClaims.length === 0 ? <EmptyState title={t("common.noData")} /> : data.pendingClaims.map((claim) => (
                <Pressable key={claim.id} accessibilityRole="button" onPress={() => router.push(`/(admin)/payments/${claim.id}` as never)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ color: theme.colors.text, flex: 1 }} numberOfLines={1}>{claim.tenant} · {claim.unit}</Text>
                    <Text style={{ color: theme.colors.warning, fontWeight: "700" }}>{money(claim.amount)}</Text>
                  </View>
                </Pressable>
              ))}
            </Card>

            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("admin.dashboard.overdue")}</Text>
              {data.topOverdue.length === 0 ? <EmptyState title={t("common.noData")} /> : data.topOverdue.map((row) => (
                <Pressable key={row.tenancyId} accessibilityRole="button" onPress={() => router.push(`/(admin)/tenants/${row.tenancyId}` as never)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                    <Text style={{ color: theme.colors.text, flex: 1 }} numberOfLines={1}>{row.tenant} · {row.unit}</Text>
                    <Text style={{ color: theme.colors.danger, fontWeight: "700" }}>{money(row.outstanding)}</Text>
                  </View>
                </Pressable>
              ))}
            </Card>

            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("admin.dashboard.ending")}</Text>
              {data.leasesEnding.length === 0 ? <EmptyState title={t("common.noData")} /> : data.leasesEnding.map((row) => (
                <View key={row.tenancyId} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
                  <Text style={{ color: theme.colors.text }}>{row.tenant} · {row.unit}</Text>
                  <Text style={{ color: theme.colors.warning }}>{formatDate(row.leaseEndDate, i18n.language)}</Text>
                </View>
              ))}
            </Card>
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.primary : theme.colors.card }}>
      <Text style={{ color: active ? "#fff" : theme.colors.text, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function Kpi({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  const theme = useTheme();
  return (
    <Card style={{ minWidth: "47%", flexGrow: 1 }}>
      <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{label}</Text>
      <Text style={{ color: danger ? theme.colors.danger : theme.colors.text, fontSize: 18, fontWeight: "800", marginTop: 3 }}>{value}</Text>
    </Card>
  );
}

function MiniBars({ data }: { data: { key: string; label: string; expected: number; collected: number }[] }) {
  const theme = useTheme();
  const max = Math.max(1, ...data.flatMap((point) => [point.expected, point.collected]));
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", height: 90 }}>
      {data.map((point) => (
        <View key={point.key} style={{ alignItems: "center", flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 64 }}>
            <View style={{ width: 7, height: Math.max(2, (point.expected / max) * 64), backgroundColor: theme.colors.border, borderRadius: 2 }} />
            <View style={{ width: 7, height: Math.max(2, (point.collected / max) * 64), backgroundColor: theme.colors.primary, borderRadius: 2 }} />
          </View>
          <Text style={{ color: theme.colors.textFaint, fontSize: 9, marginTop: 4 }}>{point.label}</Text>
        </View>
      ))}
    </View>
  );
}
