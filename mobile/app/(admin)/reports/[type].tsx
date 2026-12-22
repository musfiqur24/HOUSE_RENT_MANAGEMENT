import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { Button, Card, Input, Skeleton } from "@/components/ui/primitives";
import { useAdminBuildings, useAdminReport, useAdminTenants, useReportDefinitions } from "@/features/admin/hooks";
import { useTheme } from "@/theme/ThemeProvider";
import { formatDate, formatMonth } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { downloadAndSharePdf } from "@/lib/files";
import { adminApi } from "@/features/admin/api";

export default function AdminReportScreen() {
  const { type, tenancyId: initialTenancy } = useLocalSearchParams<{ type: string; tenancyId?: string }>();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const definitions = useReportDefinitions();
  const buildings = useAdminBuildings();
  const tenants = useAdminTenants({});
  const definition = (definitions.data || []).find((item) => item.id === type);

  const [buildingId, setBuildingId] = useState("");
  const [tenancyId, setTenancyId] = useState(initialTenancy || "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState(1);
  const params = { buildingId: buildingId || undefined, tenancyId: tenancyId || undefined, from: from || undefined, to: to || undefined, year: year || undefined, page };
  const report = useAdminReport(type, params);

  const formatCell = (value: unknown, column: { key: string; kind?: string }) => {
    if (value === null || value === undefined || value === "") return "—";
    if (column.kind === "money") return formatMoney(Number(value), i18n.language);
    if (column.kind === "percent") return `${value}%`;
    if (column.kind === "month") return formatMonth(String(value), i18n.language);
    if (column.kind === "date") return formatDate(String(value), i18n.language);
    if (column.key === "method") return t(`methods.${value}`);
    if (column.key === "type") return t(`tenant.statement.types.${value}`);
    if (column.key === "status") return t(`status.${value}`);
    return String(value);
  };

  const totalPages = report.data ? Math.max(1, Math.ceil(report.data.totalRows / report.data.pageSize)) : 1;

  return (
    <>
      <AppHeader title={definition?.title || t("admin.reports.title")} back />
      <Screen>
        <Card style={{ gap: 8 }}>
          <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{definition?.description}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Chip label={t("common.all")} active={!buildingId} onPress={() => setBuildingId("")} />
            {(buildings.data || []).map((building) => <Chip key={building.id} label={building.name} active={buildingId === building.id} onPress={() => setBuildingId(building.id)} />)}
          </ScrollView>
          {definition?.requires?.includes("tenancyId") && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {(tenants.data?.items || []).slice(0, 30).map((tenant) => (
                <Chip key={tenant.id} label={`${tenant.tenant} · ${tenant.unit}`} active={tenancyId === tenant.id} onPress={() => setTenancyId(tenant.id)} />
              ))}
            </ScrollView>
          )}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Input label={t("tenant.dashboard.statement")} placeholder="YYYY-MM" value={from} onChangeText={setFrom} style={{ flex: 1 }} />
            <Input label="→" placeholder="YYYY-MM" value={to} onChangeText={setTo} style={{ flex: 1 }} />
          </View>
          <Input label="Year" placeholder="2026" keyboardType="number-pad" value={year} onChangeText={setYear} />
        </Card>

        {report.isLoading ? <Skeleton height={220} /> : report.isError ? (
          <Card><Text style={{ color: theme.colors.danger }}>{report.error.message}</Text></Card>
        ) : report.data ? (
          <>
            <Button label={t("admin.reports.exportPdf")} variant="secondary" onPress={() => void downloadAndSharePdf(adminApi.reportPdfPath(type, params), `${type}.pdf`)} />
            <Card style={{ padding: 0 }}>
              {report.data.rows.length === 0 ? <Text style={{ padding: 16, color: theme.colors.textMuted }}>{t("common.noData")}</Text> : report.data.rows.map((row, index) => (
                <View key={index} style={{ padding: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
                  {report.data?.definition.columns.map((column) => (
                    <View key={column.key} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, paddingVertical: 2 }}>
                      <Text style={{ color: theme.colors.textMuted, fontSize: 12, flex: 1 }}>{column.labelKey.split(".").pop()}</Text>
                      <Text style={{ color: theme.colors.text, fontSize: 12, fontWeight: "600", textAlign: "right", flex: 1 }}>{formatCell(row[column.key], column)}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </Card>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Button label="←" variant="secondary" compact disabled={page <= 1} onPress={() => setPage((value) => Math.max(1, value - 1))} />
              <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>{page} / {totalPages}</Text>
              <Button label="→" variant="secondary" compact disabled={page >= totalPages} onPress={() => setPage((value) => value + 1)} />
            </View>
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: active ? theme.colors.primary : theme.colors.border, backgroundColor: active ? theme.colors.primary : theme.colors.card }}>
      <Text style={{ color: active ? "#fff" : theme.colors.text, fontSize: 11 }}>{label}</Text>
    </Pressable>
  );
}
