import { useState } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Badge, Button, Card, Input, Skeleton, statusTone } from "@/components/ui/primitives";
import { useMaintenanceRequest, useReplyMaintenance } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/dates";
import { spacing } from "@/theme/tokens";

export default function TenantMaintenanceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const query = useMaintenanceRequest(id);
  const reply = useReplyMaintenance(id);
  const [body, setBody] = useState("");
  const data = query.data;

  const absoluteUrl = (url: string) => (url.startsWith("http") ? url : `${env.apiUrl}${url}`);
  const isImage = (photo: { url: string; type?: string }) =>
    photo.type?.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(photo.url);

  return (
    <>
      <AppHeader title={data?.title || t("tenant.maintenance.title")} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        {query.isLoading ? (
          <Skeleton height={220} />
        ) : query.isError ? (
          <Card>
            <Text style={{ color: theme.colors.danger, marginBottom: spacing.sm }}>{query.error.message}</Text>
            <Pressable accessibilityRole="button" onPress={() => void query.refetch()}>
              <Text style={{ color: theme.colors.primary, fontWeight: "600" }}>{t("common.retry")}</Text>
            </Pressable>
          </Card>
        ) : data ? (
          <>
            <Card>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Badge label={t(`status.${data.status}`)} tone={statusTone(data.status)} />
                <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{formatDateTime(data.createdAt, i18n.language)}</Text>
              </View>
              <Text style={{ color: theme.colors.text, marginTop: 10 }}>{data.description}</Text>
              {(data.acknowledgedAt || data.completedAt) && (
                <View style={{ marginTop: 10, gap: 2 }}>
                  {data.acknowledgedAt && (
                    <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                      {t("tenant.maintenance.acknowledgedAt")}: {formatDateTime(data.acknowledgedAt, i18n.language)}
                    </Text>
                  )}
                  {data.completedAt && (
                    <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                      {t("tenant.maintenance.completedAt")}: {formatDateTime(data.completedAt, i18n.language)}
                    </Text>
                  )}
                </View>
              )}
              {data.photos.length > 0 && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                  {data.photos.map((photo, index) => (
                    <Pressable
                      key={`${photo.url}-${index}`}
                      accessibilityRole="button"
                      onPress={() => void Linking.openURL(absoluteUrl(photo.url))}
                    >
                      {isImage(photo) ? (
                        <Image source={{ uri: absoluteUrl(photo.url) }} style={{ width: 96, height: 96, borderRadius: 12 }} resizeMode="cover" />
                      ) : (
                        <View style={{ width: 96, height: 96, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center", padding: 6 }}>
                          <Text numberOfLines={2} style={{ color: theme.colors.textMuted, fontSize: 11, textAlign: "center" }}>
                            {photo.name || "PDF"}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  ))}
                </View>
              )}
            </Card>

            <Card>
              <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenant.maintenance.replies")}</Text>
              {data.replies.length === 0 ? (
                <Text style={{ color: theme.colors.textMuted }}>—</Text>
              ) : (
                data.replies.map((item, index) => (
                  <View key={index} style={{ paddingVertical: 8, borderBottomWidth: index === data.replies.length - 1 ? 0 : 1, borderBottomColor: theme.colors.border }}>
                    <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                      {item.authorRole === "TENANT" ? t("tenant.maintenance.replyTenant") : t("tenant.maintenance.replyAdmin")} ·{" "}
                      {formatDateTime(item.at, i18n.language)}
                    </Text>
                    <Text style={{ color: theme.colors.text, marginTop: 4 }}>{item.body}</Text>
                  </View>
                ))
              )}
              <View style={{ gap: 8, marginTop: 12 }}>
                <Input
                  label={t("tenant.maintenance.replyPlaceholder")}
                  value={body}
                  onChangeText={setBody}
                  multiline
                />
                <Button
                  label={t("tenant.maintenance.reply")}
                  loading={reply.isPending}
                  disabled={!body.trim()}
                  onPress={() =>
                    reply.mutate(
                      { body: body.trim() },
                      { onSuccess: () => setBody(""), onError: (error) => setBody((value) => value) }
                    )
                  }
                />
                {reply.error ? <Text style={{ color: theme.colors.danger }}>{reply.error.message}</Text> : null}
              </View>
            </Card>
          </>
        ) : null}
      </Screen>
    </>
  );
}
