import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Button, Card, Input } from "@/components/ui/primitives";
import { useAdminTenants, useRecordPayment } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatMoney } from "@/lib/money";

const METHODS = ["CASH", "BANK", "MOBILE_WALLET"] as const;

export default function NewPaymentScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const tenants = useAdminTenants({});
  const record = useRecordPayment();
  const [tenancyId, setTenancyId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]>("CASH");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));

  const submit = () => {
    record.mutate(
      { tenancyId, amount: Number(amount), method, reference: reference || undefined, note: note || undefined, paidAt },
      {
        onSuccess: (result) => {
          Alert.alert(t("admin.payments.recorded"), result.receiptNo || "");
          router.back();
        },
        onError: (error) => Alert.alert(t("common.error"), error.message),
      }
    );
  };

  return (
    <>
      <AppHeader title={t("admin.payments.record")} back />
      <Screen>
        <Card style={{ gap: 10 }}>
          <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("admin.payments.tenant")}</Text>
          {(tenants.data?.items || []).map((tenant) => (
            <Pressable key={tenant.id} accessibilityRole="radio" accessibilityState={{ selected: tenancyId === tenant.id }} onPress={() => setTenancyId(tenant.id)} style={{ borderWidth: 1, borderColor: tenancyId === tenant.id ? theme.colors.primary : theme.colors.border, backgroundColor: tenancyId === tenant.id ? theme.colors.primarySoft : theme.colors.card, borderRadius: 10, padding: 10 }}>
              <Text style={{ color: theme.colors.text }}>{tenant.tenant} · {tenant.unit}</Text>
              <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{formatMoney(tenant.monthlyRent, i18n.language)} / {t("admin.tenants.title")}</Text>
            </Pressable>
          ))}
        </Card>
        <Card style={{ gap: 10 }}>
          <Input label={t("admin.payments.amount")} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} placeholder="0.00" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {METHODS.map((value) => (
              <Pressable key={value} accessibilityRole="button" onPress={() => setMethod(value)} style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: method === value ? theme.colors.primary : theme.colors.card, borderWidth: 1, borderColor: theme.colors.border }}>
                <Text style={{ color: method === value ? "#fff" : theme.colors.text, fontSize: 12 }}>{t(`methods.${value}`)}</Text>
              </Pressable>
            ))}
          </View>
          <Input label={t("admin.payments.date")} value={paidAt} onChangeText={setPaidAt} placeholder="YYYY-MM-DD" />
          <Input label={t("admin.payments.reference")} value={reference} onChangeText={setReference} />
          <Input label={t("tenant.pay.note")} value={note} onChangeText={setNote} />
          <Button label={t("common.save")} loading={record.isPending} disabled={!tenancyId || !(Number(amount) > 0)} onPress={submit} />
        </Card>
      </Screen>
    </>
  );
}
