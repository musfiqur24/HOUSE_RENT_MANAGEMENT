import { useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Button, Card, Input } from "@/components/ui/primitives";
import { useCreateAnnouncement } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";

const TARGETS = ["ALL", "BUILDING", "FLOOR", "APARTMENTS"] as const;

export default function NewAnnouncement() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const create = useCreateAnnouncement();
  const [titleEn, setTitleEn] = useState("");
  const [titleBn, setTitleBn] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [bodyBn, setBodyBn] = useState("");
  const [targetType, setTargetType] = useState<(typeof TARGETS)[number]>("ALL");
  const [targetIds, setTargetIds] = useState("");
  const [sendSms, setSendSms] = useState(false);

  const submit = () =>
    create.mutate(
      {
        titleEn,
        titleBn,
        bodyEn,
        bodyBn,
        targetType,
        targetIds: targetType === "ALL" ? [] : targetIds.split(",").map((value) => value.trim()).filter(Boolean),
        sendSms,
      },
      {
        onSuccess: () => {
          Alert.alert(t("admin.more.announcements"));
          router.back();
        },
        onError: (error) => Alert.alert(t("common.error"), error.message),
      }
    );

  return (
    <>
      <AppHeader title={t("admin.more.announcements")} back />
      <Screen>
        <Card style={{ gap: 10 }}>
          <Input label="Title (English)" value={titleEn} onChangeText={setTitleEn} />
          <Input label="শিরোনাম (বাংলা)" value={titleBn} onChangeText={setTitleBn} />
          <Input label="Message (English)" value={bodyEn} onChangeText={setBodyEn} multiline />
          <Input label="বার্তা (বাংলা)" value={bodyBn} onChangeText={setBodyBn} multiline />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {TARGETS.map((value) => (
              <Button key={value} label={value} compact variant={targetType === value ? "primary" : "secondary"} onPress={() => setTargetType(value)} />
            ))}
          </View>
          {targetType !== "ALL" && <Input label="Target IDs (comma separated)" value={targetIds} onChangeText={setTargetIds} autoCapitalize="none" />}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: theme.colors.text }}>SMS</Text>
            <Switch value={sendSms} onValueChange={setSendSms} trackColor={{ true: theme.colors.primary }} />
          </View>
          <Button label={t("common.submit")} loading={create.isPending} disabled={!titleEn || !bodyEn} onPress={submit} />
        </Card>
      </Screen>
    </>
  );
}
