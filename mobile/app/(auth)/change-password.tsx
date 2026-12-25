import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button, Input } from "@/components/ui/primitives";
import { useChangePassword } from "@/features/auth/hooks";
import { changePasswordSchema, type ChangePasswordValues } from "@/features/auth/schemas";
import { useTheme } from "@/theme/ThemeProvider";

export default function ChangePasswordScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const changePassword = useChangePassword();
  const { control, handleSubmit } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const onSubmit = handleSubmit((values) => {
    changePassword.mutate(values, {
      onSuccess: (data) => router.replace((data.user.role === "TENANT" ? "/(tenant)/(tabs)" : "/(admin)/(tabs)") as never),
    });
  });

  return (
    <AuthShell title={t("auth.changeTitle")} subtitle={t("auth.changeSubtitle")}>
      <Controller control={control} name="currentPassword" render={({ field, fieldState }) => (
        <Input label={t("auth.current")} secureTextEntry value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Controller control={control} name="newPassword" render={({ field, fieldState }) => (
        <Input label={t("auth.new")} secureTextEntry value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Controller control={control} name="confirmPassword" render={({ field, fieldState }) => (
        <Input label={t("auth.confirm")} secureTextEntry value={field.value} onChangeText={field.onChange} error={fieldState.error?.message} />
      )} />
      <Text>{t("auth.passwordVisibleWarning")}</Text>
      {changePassword.error ? <Text style={{ color: theme.colors.danger }}>{changePassword.error.message}</Text> : null}
      <Button label={changePassword.isPending ? t("auth.updating") : t("auth.update")} loading={changePassword.isPending} onPress={() => onSubmit()} />
    </AuthShell>
  );
}
