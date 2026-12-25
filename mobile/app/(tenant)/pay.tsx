import { useMemo, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as WebBrowser from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Button, Card, Input } from "@/components/ui/primitives";
import { useInfiniteInvoices, usePay, useTenantSummary } from "@/features/tenant/hooks";
import { newIdempotencyKey, tenantApi } from "@/features/tenant/api";
import { useTheme } from "@/theme/ThemeProvider";
import { formatMonth } from "@/lib/dates";
import { formatMoney, toMinor } from "@/lib/money";

const METHODS = ["MOBILE_WALLET", "BANK", "CASH"] as const;

export default function PayScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const { invoiceId } = useLocalSearchParams<{ invoiceId?: string }>();
  const summary = useTenantSummary();
  const invoicesQuery = useInfiniteInvoices();
  const pay = usePay();

  const invoices = (invoicesQuery.data?.pages.flatMap((page) => page.items) ?? []).filter((invoice) => invoice.balance > 0);
  const [mode, setMode] = useState<"ONLINE" | "CLAIM">("CLAIM");
  const [amountMode, setAmountMode] = useState<"FULL" | "CUSTOM" | "MONTHS">(invoiceId ? "MONTHS" : "FULL");
  const [custom, setCustom] = useState("");
  const [selected, setSelected] = useState<string[]>(invoiceId ? [invoiceId] : []);
  const [method, setMethod] = useState<(typeof METHODS)[number]>("MOBILE_WALLET");
  const [transactionId, setTransactionId] = useState("");
  const [paidDate, setPaidDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<{ url: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [idempotencyKey] = useState(newIdempotencyKey());

  const amountMinor = useMemo(() => {
    if (amountMode === "FULL") return summary.data?.outstanding ?? 0;
    if (amountMode === "CUSTOM") return toMinor(Number(custom) || 0);
    return invoices.filter((invoice) => selected.includes(invoice.id)).reduce((sum, invoice) => sum + invoice.balance, 0);
  }, [amountMode, summary.data?.outstanding, custom, invoices, selected]);

  const toggleInvoice = (id: string) => setSelected((previous) => (previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id]));

  const pickProof = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ["image/*", "application/pdf"], copyToCacheDirectory: true });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setUploading(true);
    try {
      const uploaded = await tenantApi.uploadProof({ uri: asset.uri, name: asset.name, type: asset.mimeType || "image/jpeg" });
      setProof({ url: uploaded.url, name: asset.name });
    } catch (error) {
      Alert.alert(t("common.error"), error instanceof Error ? error.message : t("errors.generic"));
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (amountMinor <= 0) return;
    if (mode === "CLAIM" && method !== "CASH" && transactionId.trim().length < 3) return;
    pay.mutate(
      {
        mode,
        amount: amountMinor / 100,
        method: mode === "ONLINE" ? "ONLINE" : method,
        invoiceId: selected[0],
        transactionId: mode === "CLAIM" ? transactionId.trim() : undefined,
        paidAt: mode === "CLAIM" ? paidDate || undefined : undefined,
        note: note || undefined,
        proofUrl: proof?.url,
        idempotencyKey,
      },
      {
        onSuccess: async (data) => {
          if (data.mode === "ONLINE") {
            await WebBrowser.openBrowserAsync(data.checkoutUrl);
            router.replace(`/payment/result?orderId=${encodeURIComponent(data.orderId)}` as never);
          } else {
            Alert.alert(t("tenant.pay.success"), t("tenant.pay.pending"), [
              { text: "OK", onPress: () => router.replace("/(tenant)/(tabs)/payments" as never) },
            ]);
          }
        },
        onError: (error) => Alert.alert(t("tenant.pay.failed"), error.message),
      }
    );
  };

  return (
    <>
      <AppHeader title={t("tenant.pay.title")} back />
      <Screen>
        <Card>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.outstanding")}</Text>
          <Text style={{ color: theme.colors.text, fontSize: 26, fontWeight: "800" }}>{formatMoney(summary.data?.outstanding ?? 0, i18n.language)}</Text>
        </Card>

        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["FULL", "CUSTOM", "MONTHS"] as const).map((value) => (
            <Chip key={value} active={amountMode === value} label={value === "FULL" ? t("tenant.pay.full") : value === "CUSTOM" ? t("tenant.pay.custom") : t("tenant.pay.months")} onPress={() => setAmountMode(value)} />
          ))}
        </View>

        {amountMode === "CUSTOM" && (
          <Input label={t("tenant.pay.amount")} keyboardType="decimal-pad" value={custom} onChangeText={setCustom} placeholder="0.00" />
        )}
        {amountMode === "MONTHS" && (
          <View style={{ gap: 8 }}>
            {invoices.map((invoice) => {
              const active = selected.includes(invoice.id);
              return (
                <Pressable
                  key={invoice.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                  onPress={() => toggleInvoice(invoice.id)}
                  style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.primarySoft : theme.colors.card, borderRadius: 12, padding: 12 }}
                >
                  <Text style={{ color: theme.colors.text }}>{formatMonth(invoice.period, i18n.language)}</Text>
                  <Text style={{ color: theme.colors.text, fontWeight: "600" }}>{formatMoney(invoice.balance, i18n.language)}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Card>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("common.total")}</Text>
          <Text style={{ color: theme.colors.text, fontSize: 22, fontWeight: "800" }}>{formatMoney(amountMinor, i18n.language)}</Text>
        </Card>

        <View style={{ flexDirection: "row", gap: 8 }}>
          <Chip active={mode === "CLAIM"} label={t("tenant.pay.claim")} onPress={() => setMode("CLAIM")} />
        </View>

        {mode === "CLAIM" && (
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {METHODS.map((value) => <Chip key={value} active={method === value} label={t(`methods.${value}`)} onPress={() => setMethod(value)} />)}
            </View>
            <Input label={t("tenant.pay.transactionId")} value={transactionId} onChangeText={setTransactionId} autoCapitalize="characters" />
            <Input label={t("tenant.pay.date")} value={paidDate} onChangeText={setPaidDate} placeholder="YYYY-MM-DD" />
            <Input label={t("tenant.pay.note")} value={note} onChangeText={setNote} multiline />
            <Button label={uploading ? t("common.loading") : proof ? `${proof.name}` : t("tenant.pay.proof")} variant="secondary" loading={uploading} onPress={() => void pickProof()} />
          </Card>
        )}

        <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("tenant.pay.idempotent")}</Text>
        <Button
          label={pay.isPending ? t("common.loading") : t("tenant.pay.submit")}
          loading={pay.isPending}
          disabled={amountMinor <= 0 || (mode === "CLAIM" && method !== "CASH" && transactionId.trim().length < 3)}
          onPress={submit}
        />
        {pay.error ? <Text style={{ color: theme.colors.danger }}>{pay.error.message}</Text> : null}
      </Screen>
    </>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ borderRadius: 999, borderWidth: 1, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.primary : theme.colors.card, paddingHorizontal: 12, paddingVertical: 8 }}
    >
      <Text style={{ color: active ? "#fff" : theme.colors.text, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
