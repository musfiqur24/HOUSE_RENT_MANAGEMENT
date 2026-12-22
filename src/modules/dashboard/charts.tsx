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

const TOOLTIP_STYLE = { borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 12px 30px -12px rgba(15,23,42,0.35)", fontSize: 12 };
const COLORS = ["#16795c", "#f59e0b", "#3b82f6", "#ef4444", "#8b5cf6", "#14b8a6"];

function empty(height = 240) {
  return <div style={{ height }} className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">No data</div>;
}

export function BuildingCollectionChart({ data }: { data: DashboardData["byBuilding"] }) {
  const locale = useLocale();
  if (!data.length) return empty();
  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eeeb" />
          <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} interval={0} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value: number) => (value / 100).toLocaleString()} width={64} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => formatMoneyLocalized(Number(value), locale)} />
          <Bar dataKey="collected" name="Collected" fill="#16795c" radius={[4, 4, 0, 0]} maxBarSize={38} />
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
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eeeb" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value: number) => (value / 100).toLocaleString()} width={64} />
          <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => formatMoneyLocalized(Number(value), locale)} />
          <Bar dataKey="amount" name="Outstanding" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {rows.map((row, index) => <Cell key={row.bucket} fill={index === 2 ? "#ef4444" : index === 1 ? "#f59e0b" : "#16795c"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
