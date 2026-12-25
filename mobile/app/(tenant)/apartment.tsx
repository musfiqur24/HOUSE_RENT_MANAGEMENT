import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card, Skeleton } from "@/components/ui/primitives";
import { useTenantTenancy } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export default function ApartmentScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const query = useTenantTenancy();
  const data = query.data;

  return (
    <>
      <AppHeader title={t("tenant.apartment.title")} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <Skeleton height={260} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : data ? (
          <>
            <Card>
              <Text style={{ color: theme.colors.text, fontSize: 20, fontWeight: "800" }}>{data.apartment?.unitCode || "—"}</Text>
              <Text style={{ color: theme.colors.textMuted, marginBottom: 12 }}>{data.apartment?.building} {data.apartment?.floor ? `· ${data.apartment.floor}` : ""}</Text>
              <Row label={t("tenant.apartment.rent")} value={formatMoney(data.monthlyRent, i18n.language)} />
              <Row label={t("tenant.apartment.deposit")} value={formatMoney(data.deposit, i18n.language)} />
              <Row label={t("tenant.apartment.start")} value={formatDate(data.startDate, i18n.language)} />
              <Row label={t("tenant.apartment.leaseEnd")} value={data.leaseEndDate ? formatDate(data.leaseEndDate, i18n.language) : "—"} />
              <Row label={`${t("common.due")} day`} value={String(data.dueDay)} />
            </Card>
            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenant.apartment.charges")}</Text>
              {data.chargeTemplate.length === 0 ? <Text style={{ color: theme.colors.textMuted }}>—</Text> : data.chargeTemplate.map((charge, index) => (
                <Row key={index} label={charge.name} value={formatMoney(charge.amount, i18n.language)} />
              ))}
            </Card>
            {data.manager && (
              <Card>
                <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenant.apartment.manager")}</Text>
                <Row label={t("tenant.apartment.manager")} value={data.manager.name || "—"} />
                <Row label={t("tenant.apartment.phone")} value={data.manager.phone || "—"} />
                <Row label={t("tenant.apartment.email")} value={data.manager.email || "—"} />
              </Card>
            )}
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5, gap: 12 }}>
      <Text style={{ color: theme.colors.textMuted }}>{label}</Text>
      <Text style={{ color: theme.colors.text, fontWeight: "600", textAlign: "right", flexShrink: 1 }}>{value}</Text>
    </View>
  );
}
