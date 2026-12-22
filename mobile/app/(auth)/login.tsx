import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { AuthShell } from "@/components/layout/AuthShell";
import { Button, Input } from "@/components/ui/primitives";
import { useLogin } from "@/features/auth/hooks";
import { loginSchema, type LoginValues } from "@/features/auth/schemas";
import { useTheme } from "@/theme/ThemeProvider";

export default function LoginScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useTranslation();
  const login = useLogin();
  const [showPassword, setShowPassword] = useState(false);
  const { control, handleSubmit } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  const onSubmit = handleSubmit((values) => {
    login.mutate(values, {
      onSuccess: (data) => {
        if (data.user.mustChangePassword) router.replace("/(auth)/change-password" as never);
        else router.replace((data.user.role === "TENANT" ? "/(tenant)/(tabs)" : "/(admin)/(tabs)") as never);
      },
    });
  });

  return (
    <AuthShell title={t("auth.loginTitle")} subtitle={t("auth.loginSubtitle")}>
      <Controller
        control={control}
        name="identifier"
        render={({ field, fieldState }) => (
          <Input
            label={t("auth.identifier")}
            keyboardType="phone-pad"
            autoCapitalize="none"
            autoComplete="username"
            value={field.value}
            onChangeText={field.onChange}
            error={fieldState.error?.message}
          />
        )}
      />
      <View>
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <Input
              label={t("auth.password")}
              secureTextEntry={!showPassword}
              autoComplete="current-password"
              value={field.value}
              onChangeText={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? t("auth.hide") : t("auth.show")} onPress={() => setShowPassword((value) => !value)} style={{ position: "absolute", right: 12, top: 32 }}>
          <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={theme.colors.textMuted} />
        </Pressable>
      </View>

      {login.error ? <Text style={{ color: theme.colors.danger }}>{login.error.message}</Text> : null}

      <Button label={login.isPending ? t("auth.signingIn") : t("auth.signIn")} loading={login.isPending} onPress={() => onSubmit()} />
    </AuthShell>
  );
}
