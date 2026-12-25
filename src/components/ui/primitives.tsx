import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const BUTTON_VARIANTS = {
  primary: "bg-brand-600 text-white shadow-sm shadow-brand-900/20 hover:bg-brand-700 hover:shadow-md active:bg-brand-800",
  secondary: "border border-slate-300 bg-surface text-slate-900 hover:border-brand-300 hover:bg-brand-50/60",
  danger: "bg-danger text-white shadow-sm shadow-red-900/10 hover:bg-[#992c25] active:bg-[#84261f]",
  ghost: "bg-transparent text-slate-700 hover:bg-slate-100",
} as const;

export function Button({
  className,
  variant = "primary",
  loading = false,
  disabled,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON_VARIANTS; loading?: boolean }) {
  return (
    <button
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none ring-brand-600/25 transition placeholder:text-slate-400 focus:border-brand-400 focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      {...props}
    />
  );
}

/** Numeric input that selects its value on focus, so typing replaces the default instantly. */
export function NumberInput({ onFocus, ...props }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <Input
      type="number"
      onFocus={(event) => {
        event.currentTarget.select();
        onFocus?.(event);
      }}
      {...props}
    />
  );
}

export function AmountInput({
  prefix = "BDT",
  className,
  onKeyDown,
  onFocus,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { prefix?: string }) {
  return (
    <div
      className={cn(
        "flex items-stretch overflow-hidden rounded-xl border border-line bg-surface transition focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-brand-600/25",
        className
      )}
    >
      <span aria-hidden className="flex items-center border-r border-line bg-slate-50 px-3 text-xs font-medium text-ink-muted">
        {prefix}
      </span>
      <input
        inputMode="decimal"
        min={0}
        onFocus={(event) => {
          event.currentTarget.select();
          onFocus?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === "-" || event.key === "e" || event.key === "E") event.preventDefault();
          onKeyDown?.(event);
        }}
        className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm text-ink outline-none placeholder:text-slate-400"
        {...props}
      />
    </div>
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1 block text-sm font-medium text-slate-700", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none ring-brand-600/25 transition placeholder:text-slate-400 focus:border-brand-400 focus:ring-2",
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, style, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full cursor-pointer appearance-none rounded-xl border border-line bg-surface px-3 py-2.5 pr-10 text-sm text-ink outline-none ring-brand-600/25 transition hover:border-slate-300 focus:border-brand-400 focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 0.75rem center",
        backgroundSize: "1rem 1rem",
        ...style,
      }}
      {...props}
    />
  );
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(82,60,35,0.05),0_14px_30px_-22px_rgba(82,60,35,0.35)]",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("border-b border-line/70 bg-gradient-to-r from-brand-50/60 via-transparent to-transparent px-5 py-4", className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "amber" | "red" | "blue" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    green: "bg-brand-50 text-brand-800 ring-brand-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    red: "bg-red-50 text-red-700 ring-red-200",
    blue: "bg-blue-50 text-blue-700 ring-blue-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", tones[tone])}>
      {children}
    </span>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-6 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-brand-400 to-brand-700" />
          <h1 className="truncate text-xl font-bold tracking-tight text-ink sm:text-2xl">{title}</h1>
        </div>
        {subtitle && <p className="mt-1 pl-[18px] text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-gradient-to-br from-slate-50 to-surface px-6 py-12 text-center">
      <p className="font-medium text-slate-800">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">{description}</p>}
    </div>
  );
}
