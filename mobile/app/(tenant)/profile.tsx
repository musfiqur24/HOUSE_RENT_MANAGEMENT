import { useEffect, useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Button, Card, Input, Skeleton } from "@/components/ui/primitives";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { useTenantMe, useUpdateProfile } from "@/features/tenant/hooks";
import { useLogout } from "@/features/auth/hooks";
import { isBiometricEnabled, setBiometricEnabled } from "@/lib/biometrics";
import { useTheme } from "@/theme/ThemeProvider";

export default function ProfileScreen() {
  const { t } = useTranslation();
  const me = useTenantMe();

  return (
    <>
      <AppHeader title={t("tenant.profile.title")} back />
      <Screen>
        {me.isLoading ? (
          <Skeleton height={300} />
        ) : me.data ? (
          <ProfileForm
            initial={{
              name: me.data.user.name || "",
              email: me.data.user.email || "",
              address: me.data.profile?.address || "",
              occupation: me.data.profile?.occupation || "",
            }}
          />
        ) : null}
      </Screen>
    </>
  );
}

function ProfileForm({ initial }: { initial: { name: string; email: string; address: string; occupation: string } }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const update = useUpdateProfile();
  const logout = useLogout();
  const [form, setForm] = useState(initial);
  const [biometric, setBiometric] = useState(false);

  useEffect(() => {
    void isBiometricEnabled().then(setBiometric);
  }, []);

  return (
    <>
      <Card style={{ gap: 10 }}>
        <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.profile.contact")}</Text>
        <Input label={t("tenant.profile.name")} value={form.name} onChangeText={(name) => setForm((previous) => ({ ...previous, name }))} />
        <Input label={t("tenant.profile.email")} value={form.email} onChangeText={(email) => setForm((previous) => ({ ...previous, email }))} keyboardType="email-address" autoCapitalize="none" />
        <Input label={t("tenant.profile.address")} value={form.address} onChangeText={(address) => setForm((previous) => ({ ...previous, address }))} />
        <Input label={t("tenant.profile.occupation")} value={form.occupation} onChangeText={(occupation) => setForm((previous) => ({ ...previous, occupation }))} />
        <Button
          label={t("tenant.profile.save")}
          loading={update.isPending}
          onPress={() =>
            update.mutate(form, {
              onSuccess: () => Alert.alert(t("tenant.profile.saved")),
              onError: (error) => Alert.alert(t("common.error"), error.message),
            })
          }
        />
      </Card>

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.colors.text }}>{t("tenant.profile.language")}</Text>
          <LanguageSwitcher />
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ color: theme.colors.text }}>{t("tenant.profile.biometric")}</Text>
          <Switch
            value={biometric}
            onValueChange={async (value) => {
              await setBiometricEnabled(value);
              setBiometric(value);
            }}
            trackColor={{ true: theme.colors.primary }}
          />
        </View>
      </Card>

      <Button label={t("tenant.profile.logout")} variant="danger" onPress={() => logout.mutate(undefined, { onSettled: () => router.replace("/(auth)/login" as never) })} />
    </>
  );
}
