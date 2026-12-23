import Link from "next/link";
import { LayoutGrid, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ListView = "cards" | "table";

/** Href for one view, preserving the page's current filters. */
export function viewHref(basePath: string, params: Record<string, string | undefined>, view: ListView, defaultView: ListView = "cards") {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) search.set(key, value);
  if (view !== defaultView) search.set("view", view);
  const qs = search.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Cards / Table switch for list pages. Hidden on mobile, where lists always render as cards. */
export function ViewToggle({
  view,
  basePath,
  params,
  defaultView = "cards",
}: {
  view: ListView;
  basePath: string;
  params: Record<string, string | undefined>;
  defaultView?: ListView;
}) {
  const option = (value: ListView, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = view === value;
    return (
      <Link
        href={viewHref(basePath, params, value, defaultView)}
        aria-current={active ? "true" : undefined}
        className={cn(
          "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition",
          active ? "bg-[#1F2937] text-white" : "bg-white text-slate-700 hover:bg-slate-50"
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        {label}
      </Link>
    );
  };
  return (
    <div className="hidden overflow-hidden rounded-lg border border-card-border sm:inline-flex">
      {option("cards", "Cards", LayoutGrid)}
      {option("table", "Table", Table2)}
    </div>
  );
}

/** Resolves the requested view; the table view is desktop-only so mobile never scrolls sideways. */
export function resolveView(raw: string | undefined): ListView {
  return raw === "table" ? "table" : "cards";
}
