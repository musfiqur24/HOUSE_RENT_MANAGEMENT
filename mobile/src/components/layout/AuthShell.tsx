import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { LanguageSwitcher } from "./LanguageSwitcher";

/** Centered card used by login and forced password change. */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: spacing.xl }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: "flex-end", marginBottom: spacing.md }}>
            <LanguageSwitcher />
          </View>
          <View style={{ alignItems: "center", marginBottom: spacing.xl }}>
            <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: theme.colors.primary, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="home" size={30} color="#fff" />
            </View>
            <Text style={{ fontSize: 26, fontWeight: "800", color: theme.colors.text, marginTop: spacing.md }}>{t("common.appName")}</Text>
          </View>
          <View style={{ backgroundColor: theme.colors.card, borderRadius: 20, borderWidth: 1, borderColor: theme.colors.border, padding: spacing.xl, gap: spacing.md }}>
            <View>
              <Text style={{ fontSize: 20, fontWeight: "700", color: theme.colors.text }}>{title}</Text>
              <Text style={{ color: theme.colors.textMuted, marginTop: 4 }}>{subtitle}</Text>
            </View>
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
