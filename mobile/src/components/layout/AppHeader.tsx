import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/ThemeProvider";
import { spacing } from "@/theme/tokens";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { NotificationBellButton } from "@/features/notifications/NotificationBellButton";

/** Branded top bar with safe-area handling, back button, language and bell. */
export function AppHeader({
  title,
  subtitle,
  back = false,
  showBell = true,
  showLanguage = true,
  right,
}: {
  title: string;
  subtitle?: string;
  back?: boolean;
  showBell?: boolean;
  showLanguage?: boolean;
  right?: React.ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: theme.dark ? theme.colors.card : theme.colors.primary }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
        {back ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={10} style={{ padding: 4 }}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: theme.dark ? theme.colors.text : "#fff", fontSize: 17, fontWeight: "700" }}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={{ color: theme.dark ? theme.colors.textMuted : "rgba(255,255,255,0.75)", fontSize: 12 }}>{subtitle}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          {showLanguage ? <LanguageSwitcher onDark={!theme.dark} /> : null}
          {showBell ? <NotificationBellButton /> : null}
          {right}
        </View>
      </View>
    </View>
  );
}
