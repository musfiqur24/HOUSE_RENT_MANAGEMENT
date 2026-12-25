import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { useTenantMe, useTenantSummary, useTenantTenancy } from "@/features/tenant/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

export default function TenantHome() {
  const router = useRouter();
  const theme = useTheme();
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const me = useTenantMe();
  const summary = useTenantSummary();
  const tenancyQuery = useTenantTenancy();
  const data = summary.data;

  return (
    <>
      <AppHeader
        title={t("tenant.dashboard.greeting", { name: me.data?.user.name || "" })}
        subtitle={me.data?.apartment ? `${me.data.apartment.unitCode} · ${me.data.apartment.building}` : undefined}
      />
      <Screen refreshing={summary.isRefetching} onRefresh={() => void summary.refetch()}>
        {summary.isLoading ? (
          <>
            <Skeleton height={90} />
            <Skeleton height={140} />
            <Skeleton height={90} />
          </>
        ) : summary.isError ? (
          <Card>
            <Text style={{ color: theme.colors.danger, marginBottom: 8 }}>{summary.error.message}</Text>
            <Pressable accessibilityRole="button" onPress={() => void summary.refetch()}>
              <Text style={{ color: theme.colors.primary, fontWeight: "600" }}>{t("common.retry")}</Text>
            </Pressable>
          </Card>
        ) : data ? (
          <>
            {data.monthsOverdue > 0 ? (
              <View style={{ backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger, borderWidth: 1, borderRadius: 12, padding: 12 }}>
                <Text style={{ color: theme.colors.danger, fontWeight: "600" }}>
                  {t("tenant.dashboard.overdue", { months: data.monthsOverdue, amount: formatMoney(data.outstanding, locale) })}
                </Text>
              </View>
            ) : (
              <View style={{ backgroundColor: theme.colors.successSoft, borderColor: theme.colors.success, borderWidth: 1, borderRadius: 12, padding: 12 }}>
                <Text style={{ color: theme.colors.success, fontWeight: "600" }}>{t("tenant.dashboard.allClear")}</Text>
              </View>
            )}

            <View style={{ flexDirection: "row", gap: 12 }}>
              <Card style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("tenant.dashboard.dueNow")}</Text>
                <Text style={{ color: data.outstanding > 0 ? theme.colors.danger : theme.colors.text, fontSize: 20, fontWeight: "800", marginTop: 4 }}>{formatMoney(data.outstanding, locale)}</Text>
              </Card>
              <Card style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{t("tenant.dashboard.credit")}</Text>
                <Text style={{ color: theme.colors.info, fontSize: 20, fontWeight: "800", marginTop: 4 }}>{formatMoney(data.credit, locale)}</Text>
              </Card>
            </View>

            <Card>
              <Row label={t("tenant.dashboard.nextDue")} value={data.nextDueDate ? `${formatDate(data.nextDueDate, locale)} · ${formatMoney(data.nextDueAmount, locale)}` : "—"} />
              <Row label={t("tenant.dashboard.lastPayment")} value={data.lastPaymentAt ? formatDate(data.lastPaymentAt, locale) : "—"} />
              <Row label={t("common.months")} value={String(data.monthsOverdue)} />
              <Row label={t("tenant.dashboard.monthlyRent")} value={formatMoney(data.rent, locale)} />
              {data.charges.map((charge) => (
                <Row key={charge.name} label={charge.name} value={formatMoney(charge.amount, locale)} />
              ))}
              <Row label={t("tenant.dashboard.pending")} value={data.pendingCount > 0 ? `${data.pendingCount} · ${formatMoney(data.pendingAmount, locale)}` : "—"} />
              <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(tenant)/pay" as never)}
                  style={{ flex: 1, backgroundColor: theme.colors.primary, borderRadius: 12, minHeight: 48, alignItems: "center", justifyContent: "center" }}
                >
                  <Text style={{ color: "#fff", fontWeight: "700" }}>{t("tenant.dashboard.payNow")}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(tenant)/statement" as never)}
                  style={{ flex: 1, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, minHeight: 48, alignItems: "center", justifyContent: "center" }}
                >
                  <Text style={{ color: theme.colors.text, fontWeight: "600" }}>{t("tenant.dashboard.statement")}</Text>
                </Pressable>
              </View>
            </Card>

            <Text style={{ color: theme.colors.text, fontWeight: "700", fontSize: 16, marginTop: 6 }}>{t("tenant.dashboard.latestNotice")}</Text>
            {data.latestAnnouncement ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push("/(tenant)/(tabs)/more" as never)}
                style={{ backgroundColor: theme.colors.card, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, padding: 16 }}
              >
                <Text style={{ color: theme.colors.text, fontWeight: "600" }}>{data.latestAnnouncement.title}</Text>
                <Text numberOfLines={2} style={{ color: theme.colors.textMuted, marginTop: 4 }}>{data.latestAnnouncement.body}</Text>
              </Pressable>
            ) : (
              <EmptyState title={t("tenant.announcements.empty")} />
            )}

            {tenancyQuery.data && (
              <Card>
                <Text style={{ color: theme.colors.text, fontWeight: "700", marginBottom: 8 }}>{t("tenant.apartment.title")}</Text>
                <Row label={t("tenant.apartment.building")} value={tenancyQuery.data.apartment?.building || "—"} />
                <Row label={t("tenant.apartment.unit")} value={tenancyQuery.data.apartment?.unitCode || "—"} />
                <Row label={t("tenant.apartment.floor")} value={tenancyQuery.data.apartment?.floor || "—"} />
                <Row label={t("tenant.apartment.start")} value={formatDate(tenancyQuery.data.startDate, locale)} />
                <Row label={t("tenant.apartment.leaseEnd")} value={tenancyQuery.data.leaseEndDate ? formatDate(tenancyQuery.data.leaseEndDate, locale) : "—"} />
                <Row label={`${t("common.due")} day`} value={String(tenancyQuery.data.dueDay)} />
                {tenancyQuery.data.manager && (
                  <>
                    <Row label={t("tenant.apartment.manager")} value={tenancyQuery.data.manager.name || "—"} />
                    <Row label={t("tenant.apartment.phone")} value={tenancyQuery.data.manager.phone || "—"} />
                    <Row label={t("tenant.apartment.email")} value={tenancyQuery.data.manager.email || "—"} />
                  </>
                )}
              </Card>
            )}

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/(tenant)/help" as never)}
              style={{ alignSelf: "flex-end", width: "100%", maxWidth: 360 }}
            >
              <Card>
                <Text style={{ color: theme.colors.text, fontWeight: "700" }}>{t("tenant.help.title")}</Text>
                <Text numberOfLines={2} style={{ color: theme.colors.textMuted, marginTop: 4 }}>{t("tenant.help.faqPayBody")}</Text>
              </Card>
            </Pressable>
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6 }}>
      <Text style={{ color: theme.colors.textMuted }}>{label}</Text>
      <Text style={{ color: theme.colors.text, fontWeight: "600", flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}
