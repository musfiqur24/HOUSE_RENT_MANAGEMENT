import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Card, Skeleton, statusTone } from "@/components/ui/primitives";
import { useAdminApartment } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export default function ApartmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const query = useAdminApartment(id);
  const data = query.data;
  const money = (value: number) => formatMoney(value, i18n.language);

  return (
    <>
      <AppHeader title={data?.unitCode || t("admin.tabs.tenants")} subtitle={data ? `${data.building} · ${data.floor}` : undefined} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <Skeleton height={200} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : data ? (
          <>
            {data.summary ? (
              <Card>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                  <Metric label={t("admin.tenants.billed")} value={money(data.summary.totalBilled)} />
                  <Metric label={t("admin.tenants.paid")} value={money(data.summary.totalPaid)} />
                  <Metric label={t("admin.tenants.outstanding")} value={money(data.summary.outstanding)} />
                  <Metric label={t("admin.tenants.credit")} value={money(data.summary.credit)} />
                </View>
              </Card>
            ) : null}
            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenants.history")}</Text>
              {data.tenancies.map((tenancy) => (
                <View key={tenancy.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.colors.text }}>{tenancy.tenant}</Text>
                    <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{formatDate(tenancy.startDate, i18n.language)} → {tenancy.endDate ? formatDate(tenancy.endDate, i18n.language) : "…"}</Text>
                  </View>
                  <Badge label={t(`status.${tenancy.status}`)} tone={statusTone(tenancy.status)} />
                </View>
              ))}
            </Card>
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
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ minWidth: "45%" }}>
      <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{label}</Text>
      <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{value}</Text>
    </View>
  );
}
