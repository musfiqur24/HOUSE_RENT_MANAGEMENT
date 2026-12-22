import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";

/** Shown over an existing session when biometric unlock is enabled. */
export function LockScreen({ onUnlock, onSignOut }: { onUnlock: () => Promise<void>; onSignOut: () => Promise<void> }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background, alignItems: "center", justifyContent: "center", padding: 24, paddingTop: insets.top }}>
      <Ionicons name="lock-closed-outline" size={48} color={theme.colors.primary} />
      <Text style={{ color: theme.colors.text, fontSize: 22, fontWeight: "700", marginTop: 16 }}>{t("common.appName")}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void onUnlock()}
        style={{ marginTop: 24, backgroundColor: theme.colors.primary, borderRadius: 12, paddingHorizontal: 28, minHeight: 48, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ color: "#fff", fontWeight: "600" }}>{t("auth.biometric")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => void onSignOut()} style={{ marginTop: 16, padding: 8 }}>
        <Text style={{ color: theme.colors.textMuted }}>{t("common.logout")}</Text>
      </Pressable>
    </View>
  );
}
