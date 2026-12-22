import { Linking, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Button, Card } from "@/components/ui/primitives";
import { useTheme } from "@/theme/ThemeProvider";

/** Blocking maintenance / force-update screen. */
export function AppBlocked({ kind }: { kind: "maintenance" | "update" }) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.background, padding: 24 }}>
      <Card style={{ width: "100%", alignItems: "center", gap: 12 }}>
        <Ionicons name={kind === "maintenance" ? "construct-outline" : "cloud-download-outline"} size={44} color={theme.colors.primary} />
        <Text style={{ color: theme.colors.text, fontSize: 20, fontWeight: "800", textAlign: "center" }}>
          {kind === "maintenance" ? t("app.maintenanceTitle") : t("app.updateTitle")}
        </Text>
        <Text style={{ color: theme.colors.textMuted, textAlign: "center" }}>
          {kind === "maintenance" ? t("app.maintenanceBody") : t("app.updateBody")}
        </Text>
        {kind === "update" && (
          <Button
            label={t("app.update")}
            onPress={() => {
              void Linking.openURL("market://details?id=com.homerental.app").catch(() => Linking.openURL("https://play.google.com/store/apps/details?id=com.homerental.app"));
            }}
          />
        )}
      </Card>
    </View>
  );
}
