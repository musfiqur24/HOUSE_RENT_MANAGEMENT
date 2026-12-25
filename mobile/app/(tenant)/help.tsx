import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card } from "@/components/ui/primitives";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";

export default function TenantHelpScreen() {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <>
      <AppHeader title={t("tenant.help.title")} back />
      <Screen>
        <Card>
          <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.help.faqPayTitle")}</Text>
          <Text style={{ color: theme.colors.textMuted, marginTop: spacing.xs }}>{t("tenant.help.faqPayBody")}</Text>
        </Card>
        <Card>
          <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.help.faqInvoiceTitle")}</Text>
          <Text style={{ color: theme.colors.textMuted, marginTop: spacing.xs }}>{t("tenant.help.faqInvoiceBody")}</Text>
        </Card>
        <Card>
          <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.help.contactTitle")}</Text>
          <Text style={{ color: theme.colors.textMuted, marginTop: spacing.xs }}>{t("tenant.help.contactBody")}</Text>
        </Card>
      </Screen>
    </>
  );
}
