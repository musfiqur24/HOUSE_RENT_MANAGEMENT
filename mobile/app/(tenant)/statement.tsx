import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Button, Card, EmptyState, Input, Skeleton, statusTone } from "@/components/ui/primitives";
import { useTenantStatement } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadAndSharePdf } from "@/lib/files";

const TYPES = ["", "INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"] as const;

export default function StatementScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const [type, setType] = useState<string>("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const query = useTenantStatement({ type: type || undefined, from: from || undefined, to: to || undefined });
  const first = query.data?.pages[0];
  const ledger = query.data?.pages.flatMap((page) => page.ledger) ?? [];
  const pdfQuery = new URLSearchParams({ ...(type ? { type } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();

  return (
    <>
      <AppHeader title={t("tenant.statement.title")} back />
      <Screen>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {TYPES.map((value) => (
            <Pressable
              key={value || "all"}
              accessibilityRole="button"
              onPress={() => setType(value)}
              style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: type === value ? theme.colors.primary : theme.colors.card, borderWidth: 1, borderColor: theme.colors.border }}
            >
              <Text style={{ color: type === value ? "#fff" : theme.colors.text, fontSize: 12 }}>{value ? t(`tenant.statement.types.${value}`) : t("common.all")}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Input label={t("common.date")} placeholder="YYYY-MM-DD" value={from} onChangeText={setFrom} style={{ flex: 1 }} />
          <Input label="→" placeholder="YYYY-MM-DD" value={to} onChangeText={setTo} style={{ flex: 1 }} />
        </View>

        {query.isLoading ? <Skeleton height={180} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : first ? (
          <>
            <Card>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                <Metric label={t("common.billed")} value={formatMoney(first.summary.totalBilled, i18n.language)} />
                <Metric label={t("common.paid")} value={formatMoney(first.summary.totalPaid, i18n.language)} />
                <Metric label={t("common.outstanding")} value={formatMoney(first.summary.outstanding, i18n.language)} />
                <Metric label={t("common.credit")} value={formatMoney(first.summary.credit, i18n.language)} />
              </View>
            </Card>

            <Text style={{ color: theme.colors.text, fontWeight: "700", fontSize: 16 }}>{t("tenant.statement.months")}</Text>
            {first.months.length === 0 ? <EmptyState title={t("tenant.statement.empty")} /> : first.months.map((month) => (
              <Card key={month.invoiceId}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{formatMonth(month.period, i18n.language)}</Text>
                  <Badge label={t(`status.${month.status}`)} tone={statusTone(month.status)} />
                </View>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.billed")}: {formatMoney(month.billed, i18n.language)}</Text>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.paid")}: {formatMoney(month.paid, i18n.language)}</Text>
                  <Text style={{ color: month.balance > 0 ? theme.colors.danger : theme.colors.textMuted, fontSize: 12 }}>{t("common.balance")}: {formatMoney(month.balance, i18n.language)}</Text>
                </View>
                {month.paid > 0 && month.balance > 0 && (
                  <Text style={{ color: theme.colors.warning, fontSize: 12, marginTop: 4 }}>
                    {t("tenant.statement.partial", { paid: formatMoney(month.paid, i18n.language), total: formatMoney(month.billed, i18n.language) })}
                  </Text>
                )}
                {month.paidOn && month.allocations.some((allocation) => allocation.receiptNo) && (
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>
                    {t("tenant.statement.paidLater", { month: formatMonth(month.paidOn.slice(0, 7), i18n.language), receipt: month.allocations.find((allocation) => allocation.receiptNo)?.receiptNo })}
                  </Text>
                )}
              </Card>
            ))}

            <Text style={{ color: theme.colors.text, fontWeight: "700", fontSize: 16 }}>{t("tenant.statement.ledger")}</Text>
            {ledger.length === 0 ? <EmptyState title={t("tenant.statement.empty")} /> : ledger.map((entry) => (
              <View key={entry._id} style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "600", fontSize: 13 }}>{t(`tenant.statement.types.${entry.type}`)}</Text>
                  <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{formatDate(entry.date, i18n.language)}{entry.note ? ` · ${entry.note}` : ""}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ color: theme.colors.text, fontSize: 12 }}>{entry.debit ? `+${formatMoney(entry.debit, i18n.language)}` : entry.credit ? `−${formatMoney(entry.credit, i18n.language)}` : "—"}</Text>
                  <Text style={{ color: entry.runningBalance < 0 ? theme.colors.info : theme.colors.textMuted, fontSize: 11 }}>{formatMoney(entry.runningBalance, i18n.language)}</Text>
                </View>
              </View>
            ))}
            {query.hasNextPage && (
              <Button label={t("common.viewAll")} variant="secondary" loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} />
            )}
          </>
        ) : null}

        <Button label={t("common.download") + " PDF"} variant="secondary" onPress={() => void downloadAndSharePdf(`/api/mobile/v1/me/statement/pdf${pdfQuery ? `?${pdfQuery}` : ""}`, "statement.pdf")} />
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
