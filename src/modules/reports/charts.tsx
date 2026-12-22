"use client";

import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";

export type MonthlyPoint = {
  key: string;
  label: string;
  expected: number;
  collected: number;
  lastYear: number;
};

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: "1px solid #e2e8f0",
  boxShadow: "0 12px 30px -12px rgba(15,23,42,0.35)",
  fontSize: 12,
};

/** Grouped bars (expected vs collected) with last year's collection as a line. */
export function CollectionChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <div className="h-[300px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8eeeb" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "#64748b", fontSize: 11 }} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickFormatter={(value: number) => (value / 100).toLocaleString()}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value, name) => [formatMoney(Number(value)), String(name)]}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="expected" name="Expected" fill="#b9d8ca" radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar dataKey="collected" name="Collected" fill="#16795c" radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Line
            dataKey="lastYear"
            name="Last year"
            type="monotone"
            stroke="#f59e0b"
            strokeWidth={2}
            dot={{ r: 3, fill: "#f59e0b", strokeWidth: 0 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Donut showing how much of this month's expected rent has been collected. */
export function CollectionDonut({ rate, collected, expected }: { rate: number; collected: number; expected: number }) {
  const remaining = Math.max(0, expected - collected);
  const data =
    collected > 0 || remaining > 0
      ? [
          { name: "Collected", value: Math.max(0, collected) },
          { name: "Remaining", value: remaining },
        ]
      : [
          { name: "Collected", value: 0 },
          { name: "Remaining", value: 1 },
        ];

  return (
    <div className="relative h-[210px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            innerRadius={68}
            outerRadius={90}
            startAngle={90}
            endAngle={-270}
            stroke="none"
            paddingAngle={2}
          >
            <Cell fill="#16795c" />
            <Cell fill="#e5eae7" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold tracking-tight text-slate-900">{rate}%</span>
        <span className="text-xs text-slate-400">collected</span>
      </div>
    </div>
  );
}
