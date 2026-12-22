import { useEffect } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useTranslation } from "react-i18next";
import { Button, Card } from "@/components/ui/primitives";
import { Screen } from "@/components/layout/Screen";
import { useTheme } from "@/theme/ThemeProvider";
import { env } from "@/lib/env";

/** App Links target for https://<domain>/i/<token>; opens the public web receipt. */
export default function PublicInvoiceLink() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const theme = useTheme();
  const { t } = useTranslation();
  const url = `${env.appUrl.replace(/\/+$/, "")}/i/${token}`;

  useEffect(() => {
    if (token) void WebBrowser.openBrowserAsync(url);
  }, [token, url]);

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, justifyContent: "center" }}>
        <Card style={{ gap: 12, alignItems: "center" }}>
          <Text style={{ color: theme.colors.text, fontWeight: "700", textAlign: "center" }}>{t("common.loading")}</Text>
          <Button label={t("common.open")} onPress={() => void WebBrowser.openBrowserAsync(url)} />
        </Card>
      </View>
    </Screen>
  );
}
