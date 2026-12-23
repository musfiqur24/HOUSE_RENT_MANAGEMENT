import * as React from "react";
import { cn } from "@/lib/utils";

/** Clean neutral card header; the tone only tints the icon as a subtle accent. */
const TONES = {
  green: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#176B52]" },
  amber: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#B45309]" },
  rose: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#B3362D]" },
  blue: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#2563EB]" },
  violet: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#6D4AAF]" },
  teal: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#0F766E]" },
  slate: { header: "bg-[#F6F7F8]", body: "bg-white", icon: "text-[#4A4038]" },
} as const;

export type AppCardTone = keyof typeof TONES;

/**
 * The single card surface for the app: tinted header, cream body, optional action footer.
 * Pages must use this instead of one-off bordered containers so colors and spacing stay consistent.
 */
export function AppCard({
  title,
  icon: Icon,
  action,
  children,
  footer,
  tone = "green",
  className,
  bodyClassName,
  headerClassName,
  id,
}: {
  title: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  tone?: AppCardTone;
  className?: string;
  bodyClassName?: string;
  headerClassName?: string;
  id?: string;
}) {
  const colors = TONES[tone];
  return (
    <section
      id={id}
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-neutral-200 shadow-[0_1px_2px_rgba(20,80,61,0.06),0_10px_24px_-20px_rgba(20,80,61,0.35)]",
        className
      )}
    >
      <header className={cn("flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3", colors.header, headerClassName)}>
        <div className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className={cn("h-4 w-4 shrink-0", colors.icon)} aria-hidden />}
          <h2 className="truncate text-sm font-normal text-black">{title}</h2>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      <div className={cn("flex-1 px-4 py-4 text-black", colors.body, bodyClassName)}>{children}</div>
      {footer && <footer className="border-t border-neutral-200 bg-card-footer px-4 py-3">{footer}</footer>}
    </section>
  );
}
