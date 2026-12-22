import { ActivityIndicator, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Button, Card } from "@/components/ui/primitives";
import { Screen } from "@/components/layout/Screen";
import { tenantApi } from "@/features/tenant/api";
import { useTheme } from "@/theme/ThemeProvider";

/** Gateway return page. The app only polls; the server webhook confirms the payment. */
export default function PaymentResult() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ["gateway-status", orderId],
    queryFn: () => tenantApi.gatewayStatus(orderId!),
    enabled: !!orderId,
    refetchInterval: (query) => (query.state.data?.state === "PENDING" || !query.state.data ? 5000 : false),
  });
  const state = query.data?.state || "PENDING";

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
        <Card style={{ width: "100%", alignItems: "center", gap: 10 }}>
          <Ionicons
            name={state === "CONFIRMED" ? "checkmark-circle" : state === "PENDING" ? "time-outline" : "alert-circle"}
            size={44}
            color={state === "CONFIRMED" ? theme.colors.success : state === "PENDING" ? theme.colors.warning : theme.colors.danger}
          />
          {state === "PENDING" ? (
            <>
              <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.pay.pending")}</Text>
              <ActivityIndicator color={theme.colors.primary} />
            </>
          ) : state === "CONFIRMED" ? (
            <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.pay.success")}</Text>
          ) : (
            <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.pay.failed")}</Text>
          )}
          <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{orderId}</Text>
          <Button label={t("tenant.tabs.payments")} onPress={() => router.replace("/(tenant)/(tabs)/payments" as never)} />
          <Button label={t("tenant.tabs.home")} variant="secondary" onPress={() => router.replace("/(tenant)/(tabs)" as never)} />
        </Card>
      </View>
    </Screen>
  );
}
