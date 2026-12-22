import { Text, View } from "react-native";
import { Link } from "expo-router";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";

export default function NotFound() {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.background, padding: 24, gap: 12 }}>
      <Text style={{ color: theme.colors.text, fontSize: 20, fontWeight: "700" }}>{t("errors.notFound")}</Text>
      <Link href="/" style={{ color: theme.colors.primary, fontWeight: "600" }}>
        {t("common.back")}
      </Link>
    </View>
  );
}
