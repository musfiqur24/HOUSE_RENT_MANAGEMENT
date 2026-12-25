import { useState } from "react";
import { Alert, Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Button, Card, EmptyState, Input, Skeleton } from "@/components/ui/primitives";
import { useCreateMaintenance, useMaintenanceRequests } from "@/features/tenant/hooks";
import { tenantApi } from "@/features/tenant/api";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDateTime } from "@/lib/dates";
import { spacing } from "@/theme/tokens";

type Photo = { url: string; name?: string; type?: string; size?: number };

export default function TenantMaintenanceScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const query = useMaintenanceRequests();
  const create = useCreateMaintenance();

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [uploading, setUploading] = useState(false);

  const pickPhoto = async () => {
    if (photos.length >= 5) return;
    const result = await DocumentPicker.getDocumentAsync({ type: ["image/*", "application/pdf"], copyToCacheDirectory: true });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setUploading(true);
    try {
      const uploaded = await tenantApi.uploadProof({ uri: asset.uri, name: asset.name, type: asset.mimeType || "image/jpeg" });
      setPhotos((previous) => [...previous, { url: uploaded.url, name: asset.name, type: uploaded.type, size: uploaded.size }]);
    } catch (error) {
      Alert.alert(t("common.error"), error instanceof Error ? error.message : t("errors.generic"));
    } finally {
      setUploading(false);
    }
  };

  const submit = () => {
    if (title.trim().length < 3 || description.trim().length < 5) return;
    create.mutate(
      { title: title.trim(), description: description.trim(), photos },
      {
        onSuccess: () => {
          setShowForm(false);
          setTitle("");
          setDescription("");
          setPhotos([]);
        },
        onError: (error) => Alert.alert(t("common.error"), error.message),
      }
    );
  };

  return (
    <>
      <AppHeader title={t("tenant.maintenance.title")} back />
      <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
        <Button
          label={showForm ? t("common.cancel") : t("tenant.maintenance.newRequest")}
          onPress={() => setShowForm((value) => !value)}
        />

        {showForm && (
          <Card style={{ gap: 10 }}>
            <Input label={t("tenant.maintenance.requestTitle")} value={title} onChangeText={setTitle} />
            <Input label={t("tenant.maintenance.description")} value={description} onChangeText={setDescription} multiline />
            <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("tenant.maintenance.photos")}</Text>
            {photos.map((photo, index) => (
              <Text key={`${photo.url}-${index}`} numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                {photo.name || photo.url}
              </Text>
            ))}
            <Button
              label={uploading ? t("common.loading") : t("tenant.maintenance.addPhoto")}
              variant="secondary"
              loading={uploading}
              onPress={() => void pickPhoto()}
            />
            <Button
              label={t("tenant.maintenance.newRequest")}
              loading={create.isPending}
              disabled={title.trim().length < 3 || description.trim().length < 5}
              onPress={submit}
            />
          </Card>
        )}

        {query.isLoading ? (
          <Skeleton height={110} />
        ) : query.isError ? (
          <Card>
            <Text style={{ color: theme.colors.danger, marginBottom: spacing.sm }}>{query.error.message}</Text>
            <Pressable accessibilityRole="button" onPress={() => void query.refetch()}>
              <Text style={{ color: theme.colors.primary, fontWeight: "600" }}>{t("common.retry")}</Text>
            </Pressable>
          </Card>
        ) : !query.data?.length ? (
          <EmptyState title={t("tenant.maintenance.emptyTitle")} hint={t("tenant.maintenance.emptyBody")} />
        ) : (
          query.data.map((request) => (
            <Pressable
              key={request._id}
              accessibilityRole="button"
              onPress={() => router.push(`/(tenant)/maintenance/${request._id}` as never)}
            >
              <Card>
                <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{request.title}</Text>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 2 }}>
                  {t(`status.${request.status}`)} · {formatDateTime(request.createdAt, i18n.language)}
                </Text>
                <Text numberOfLines={2} style={{ color: theme.colors.textMuted, marginTop: 6 }}>
                  {request.description}
                </Text>
                {request.photos.length > 0 && (
                  <Text style={{ color: theme.colors.textMuted, fontSize: 12, marginTop: 4 }}>
                    {t("tenant.maintenance.photosCount", { count: request.photos.length })}
                  </Text>
                )}
              </Card>
            </Pressable>
          ))
        )}
      </Screen>
    </>
  );
}
