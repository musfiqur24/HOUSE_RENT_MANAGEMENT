import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card, Skeleton } from "@/components/ui/primitives";
import { useReportDefinitions } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";

export default function AdminReportsTab() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useReportDefinitions();

  return (
    <>
      <AppHeader title={t("admin.reports.title")} />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? <><Skeleton height={70} /><Skeleton height={70} /></> : (query.data || []).map((report) => (
          <Pressable key={report.id} accessibilityRole="button" onPress={() => router.push(`/(admin)/reports/${report.id}` as never)}>
            <Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="document-text-outline" size={22} color={theme.colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{report.title}</Text>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 2 }}>{report.description}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.textFaint} />
            </Card>
          </Pressable>
        ))}
      </Screen>
    </>
  );
}
