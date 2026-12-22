import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Button, Card, Skeleton, statusTone } from "@/components/ui/primitives";
import { useAdminTenant } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export default function AdminTenantDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useAdminTenant(id);
  const data = query.data;
  const money = (value: number) => formatMoney(value, i18n.language);

  return (
    <>
      <AppHeader title={data?.tenant || t("admin.tenants.title")} subtitle={data ? `${data.building} · ${data.unit}` : undefined} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <Skeleton height={220} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : data ? (
          <>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{data.phone}</Text>
                <Badge label={t(`status.${data.status}`)} tone={statusTone(data.status)} />
              </View>
              <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>{formatDate(data.startDate, i18n.language)} → {data.endDate ? formatDate(data.endDate, i18n.language) : "…"}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 12 }}>
                <Metric label={t("admin.tenants.billed")} value={money(data.summary.totalBilled)} />
                <Metric label={t("admin.tenants.paid")} value={money(data.summary.totalPaid)} />
                <Metric label={t("admin.tenants.outstanding")} value={money(data.summary.outstanding)} danger />
                <Metric label={t("admin.tenants.credit")} value={money(data.summary.credit)} />
              </View>
              <Button label={t("admin.reports.title")} variant="secondary" onPress={() => router.push(`/(admin)/reports/tenant-rent?tenancyId=${id}` as never)} style={{ marginTop: 12 }} />
            </Card>

            <Text style={{ color: theme.colors.text, fontWeight: "700", fontSize: 16 }}>{t("tenant.statement.months")}</Text>
            {data.months.map((month) => (
              <Card key={month.invoiceId}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{formatMonth(month.period, i18n.language)}</Text>
                  <Badge label={t(`status.${month.status}`)} tone={statusTone(month.status)} />
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.paid")}: {money(month.paid)}</Text>
                  <Text style={{ color: month.balance > 0 ? theme.colors.danger : theme.colors.textMuted, fontSize: 12 }}>{t("common.balance")}: {money(month.balance)}</Text>
                </View>
              </Card>
            ))}

            <Text style={{ color: theme.colors.text, fontWeight: "700", fontSize: 16 }}>{t("tenant.statement.ledger")}</Text>
            {data.ledger.slice(-20).map((entry) => (
              <View key={entry._id} style={{ flexDirection: "row", justifyContent: "space-between", borderBottomColor: theme.colors.border, borderBottomWidth: 1, paddingVertical: 6 }}>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{formatDate(entry.date, i18n.language)} · {entry.type}</Text>
                <Text style={{ color: theme.colors.text, fontSize: 12 }}>{money(entry.runningBalance)}</Text>
              </View>
            ))}
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Metric({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ minWidth: "45%" }}>
      <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{label}</Text>
      <Text style={{ color: danger ? theme.colors.danger : theme.colors.text, fontWeight: "700" }}>{value}</Text>
    </View>
  );
}
