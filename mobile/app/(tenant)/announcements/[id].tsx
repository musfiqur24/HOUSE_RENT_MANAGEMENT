import { Text } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card, Skeleton } from "@/components/ui/primitives";
import { tenantApi } from "@/features/tenant/api";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDateTime } from "@/lib/dates";

export default function AnnouncementDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const query = useQuery({ queryKey: ["tenant", "announcement", id], queryFn: () => tenantApi.announcement(id), enabled: !!id });

  return (
    <>
      <AppHeader title={t("tenant.announcements.title")} back />
      <Screen>
        {query.isLoading ? <Skeleton height={160} /> : query.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{query.error.message}</Text></Card>
        ) : query.data ? (
          <Card>
            <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: "800" }}>{query.data.title}</Text>
            <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>{formatDateTime(query.data.publishAt, i18n.language)}</Text>
            {query.data.fallback ? <Text style={{ color: theme.colors.warning, fontSize: 12, marginTop: 8 }}>{t("tenant.announcements.fallback")}</Text> : null}
            <Text style={{ color: theme.colors.text, marginTop: 12, lineHeight: 22 }}>{query.data.body}</Text>
          </Card>
        ) : null}
      </Screen>
    </>
  );
}
