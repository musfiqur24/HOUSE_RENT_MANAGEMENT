import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Button, Card, Divider, Skeleton, statusTone } from "@/components/ui/primitives";
import { useTenantInvoice } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadAndSharePdf } from "@/lib/files";

export default function InvoiceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const query = useTenantInvoice(id);

  return (
    <>
      <AppHeader title={t("tenant.invoices.detail", { period: query.data ? formatMonth(query.data.period, i18n.language) : "" })} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <Skeleton height={220} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : query.data ? (
          <>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Badge label={t(`status.${query.data.status}`)} tone={statusTone(query.data.status)} />
                <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.due")}: {formatDate(query.data.dueDate, i18n.language)}</Text>
              </View>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginTop: 10 }}>{t("tenant.invoices.lineItems")}</Text>
              {query.data.lineItems.map((line, index) => (
                <View key={index} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6 }}>
                  <Text style={{ color: theme.colors.textMuted, flex: 1 }}>{line.name}</Text>
                  <Text style={{ color: theme.colors.text }}>{formatMoney(line.amount, i18n.language)}</Text>
                </View>
              ))}
              <Divider />
              <Row label={t("common.total")} value={formatMoney(query.data.total, i18n.language)} strong />
              <Row label={t("common.paid")} value={formatMoney(query.data.paidAmount, i18n.language)} />
              <Row label={t("tenant.invoices.paidFromAdvance")} value={formatMoney(query.data.paidFromAdvance, i18n.language)} />
              <Row label={t("common.balance")} value={formatMoney(query.data.balance, i18n.language)} strong danger={query.data.balance > 0} />
            </Card>

            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenant.invoices.allocations")}</Text>
              {query.data.allocations.length === 0 ? <Text style={{ color: theme.colors.textMuted }}>—</Text> : query.data.allocations.map((allocation) => (
                <View key={allocation.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
                  <Text style={{ color: theme.colors.textMuted, flex: 1 }}>{allocation.source === "CREDIT" ? t("common.credit") : `#${allocation.receiptNo || "—"}`}</Text>
                  <Text style={{ color: theme.colors.text }}>{formatMoney(allocation.amount, i18n.language)}</Text>
                </View>
              ))}
            </Card>

            <Button
              label={t("tenant.invoices.download")}
              variant="secondary"
              onPress={() => void downloadAndSharePdf(`/api/mobile/v1/me/invoices/${id}/pdf`, `invoice-${query.data?.period || id}.pdf`)}
            />
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Row({ label, value, strong, danger }: { label: string; value: string; strong?: boolean; danger?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
      <Text style={{ color: theme.colors.textMuted, fontWeight: strong ? "700" : "400" }}>{label}</Text>
      <Text style={{ color: danger ? theme.colors.danger : theme.colors.text, fontWeight: strong ? "700" : "400" }}>{value}</Text>
    </View>
  );
}
