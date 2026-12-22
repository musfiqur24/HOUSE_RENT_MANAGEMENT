import { useMemo, useState } from "react";
import { Alert, Image, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Button, Card, Input, Skeleton, statusTone } from "@/components/ui/primitives";
import { useAdminPayment, useApprovePayment, useRejectPayment } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { env } from "@/lib/env";

export default function AdminPaymentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const query = useAdminPayment(id);
  const approve = useApprovePayment();
  const reject = useRejectPayment();
  const data = query.data;
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [reason, setReason] = useState("");

  const defaults = useMemo(() => {
    if (!data) return {} as Record<string, string>;
    let remaining = data.amount;
    const next: Record<string, string> = {};
    for (const invoice of data.openInvoices) {
      const applied = Math.max(0, Math.min(remaining, invoice.balance));
      remaining -= applied;
      next[invoice.id] = (applied / 100).toFixed(2);
    }
    return next;
  }, [data]);
  const valueFor = (id: string) => overrides[id] ?? defaults[id] ?? "";

  const allocations = (data?.openInvoices || [])
    .map((invoice) => ({ invoiceId: invoice.id, amount: Number(valueFor(invoice.id) || 0) }))
    .filter((allocation) => allocation.amount > 0);

  return (
    <>
      <AppHeader title={data?.receiptNo || t("admin.payments.title")} back />
      <Screen>
        {query.isLoading ? <Skeleton height={220} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : data ? (
          <>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ color: theme.colors.text, fontWeight: "800", fontSize: 18 }}>{formatMoney(data.amount, i18n.language)}</Text>
                <Badge label={t(`status.${data.status}`)} tone={statusTone(data.status)} />
              </View>
              <Text style={{ color: theme.colors.textMuted, marginTop: 4 }}>{data.tenant} · {data.unit}</Text>
              <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 2 }}>{formatDate(data.paidAt, i18n.language)} · {t(`methods.${data.method}`)}{data.reference ? ` · ${data.reference}` : ""}</Text>
              {data.proofUrl ? <Image source={{ uri: `${env.apiUrl}${data.proofUrl}` }} style={{ width: "100%", height: 200, marginTop: 10, borderRadius: 10 }} resizeMode="contain" /> : null}
            </Card>

            {data.allocations.length > 0 && (
              <Card>
                <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenant.invoices.allocations")}</Text>
                {data.allocations.map((allocation) => (
                  <View key={allocation.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
                    <Text style={{ color: theme.colors.textMuted }}>{allocation.period || "—"} · {allocation.source}</Text>
                    <Text style={{ color: theme.colors.text }}>{formatMoney(allocation.amount, i18n.language)}</Text>
                  </View>
                ))}
              </Card>
            )}

            {data.status === "PENDING_CONFIRMATION" && (
              <>
                <Card style={{ gap: 10 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("admin.payments.approve")}</Text>
                  {data.openInvoices.length === 0 ? <Text style={{ color: theme.colors.textMuted }}>—</Text> : data.openInvoices.map((invoice) => (
                    <View key={invoice.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: theme.colors.text }}>{invoice.period}</Text>
                        <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{t("common.balance")}: {formatMoney(invoice.balance, i18n.language)}</Text>
                      </View>
                      <Input
                        keyboardType="decimal-pad"
                        value={valueFor(invoice.id)}
                        onChangeText={(value) => setOverrides((previous) => ({ ...previous, [invoice.id]: value }))}
                        style={{ width: 110 }}
                        accessibilityLabel={`${invoice.period} amount`}
                      />
                    </View>
                  ))}
                  <Button
                    label={t("admin.payments.approve")}
                    loading={approve.isPending}
                    onPress={() =>
                      approve.mutate(
                        { id, allocations: allocations.length ? allocations : undefined },
                        {
                          onSuccess: () => Alert.alert(t("admin.payments.approved")),
                          onError: (error) => Alert.alert(t("common.error"), error.message),
                        }
                      )
                    }
                  />
                </Card>

                <Card style={{ gap: 10 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("admin.payments.reject")}</Text>
                  <Input label={t("admin.payments.reason")} value={reason} onChangeText={setReason} />
                  <Button
                    label={t("admin.payments.reject")}
                    variant="danger"
                    loading={reject.isPending}
                    onPress={() =>
                      reject.mutate(
                        { id, reason: reason || undefined },
                        {
                          onSuccess: () => Alert.alert(t("admin.payments.rejected")),
                          onError: (error) => Alert.alert(t("common.error"), error.message),
                        }
                      )
                    }
                  />
                </Card>
              </>
            )}
          </>
        ) : null}
      </Screen>
    </>
  );
}
