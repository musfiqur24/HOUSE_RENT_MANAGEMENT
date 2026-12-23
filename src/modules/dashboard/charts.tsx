"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoneyLocalized } from "@/lib/format";
import type { DashboardData } from "./service";

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: "1px solid #e8dac5",
  background: "#fffdf9",
  boxShadow: "0 12px 30px -12px rgba(47,38,31,0.35)",
  fontSize: 12,
};
const GRID = "#efe4d2";
const COLORS = ["#176b52", "#d9822b", "#3b82f6", "#b3362d", "#8b5cf6", "#14b8a6"];

/** Compact axis ticks so long BDT amounts never clip the Y axis. */
function compact(value: number) {
  const major = value / 100;
  if (Math.abs(major) >= 1_000_000) return `${(major / 1_000_000).toFixed(1)}M`;
  if (Math.abs(major) >= 1_000) return `${Math.round(major / 1_000)}k`;
  return String(major);
}

function empty(height = 240) {
  return <div style={{ height }} className="flex items-center justify-center rounded-xl border border-dashed border-line text-xs text-slate-400">No data</div>;
}

export function BuildingCollectionChart({ data }: { data: DashboardData["byBuilding"] }) {
  const locale = useLocale();
  if (!data.length) return empty();
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
          <XAxis
            dataKey="name"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#6b5d50", fontSize: 11 }}
            interval={0}
            tickFormatter={(value: string) => (value.length > 12 ? `${value.slice(0, 11)}…` : value)}
          />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#8a7765", fontSize: 10 }} tickFormatter={(value: number) => compact(value)} width={52} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => formatMoneyLocalized(Number(value), locale)} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="collected" name="Collected" fill="#176b52" radius={[6, 6, 0, 0]} maxBarSize={38} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MethodSplitChart({ data }: { data: DashboardData["methods"] }) {
  const locale = useLocale();
  const t = useTranslations("methods");
  if (!data.length) return empty();
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="amount" nameKey="method" innerRadius={52} outerRadius={82} paddingAngle={2} stroke="none">
            {data.map((entry, index) => <Cell key={entry.method} fill={COLORS[index % COLORS.length]} />)}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value, name) => [formatMoneyLocalized(Number(value), locale), t(String(name) as never)]} />
          <Legend
            iconType="circle"
            wrapperStyle={{ fontSize: 11 }}
            formatter={(value) => t(String(value) as never)}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AgingChart({ data }: { data: DashboardData["aging"] }) {
  const locale = useLocale();
  const t = useTranslations("dashboard.aging");
  const rows = data.map((row) => ({ ...row, label: t(row.bucket) }));
  if (!rows.some((row) => row.amount > 0)) return empty();
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#6b5d50", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#8a7765", fontSize: 10 }} tickFormatter={(value: number) => compact(value)} width={52} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => formatMoneyLocalized(Number(value), locale)} />
          <Bar dataKey="amount" name="Outstanding" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {rows.map((row, index) => <Cell key={row.bucket} fill={index === 2 ? "#b3362d" : index === 1 ? "#d9822b" : "#176b52"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
