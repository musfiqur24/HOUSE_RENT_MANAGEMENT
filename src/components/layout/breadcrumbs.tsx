"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, Home } from "lucide-react";

type Crumb = { label: string; href?: string };

// Session-long cache so revisiting a page does not refetch its trail.
const cache = new Map<string, Crumb[]>();

/** Path-aware breadcrumb trail with real entity names; shown at the top of every page surface. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const [items, setItems] = useState<Crumb[]>([]);

  useEffect(() => {
    if (!pathname) return;
    const cached = cache.get(pathname);
    if (cached) {
      setItems(cached);
      return;
    }
    setItems([]);
    const controller = new AbortController();
    fetch(`/api/breadcrumbs?path=${encodeURIComponent(pathname)}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        if (!json?.items) return;
        cache.set(pathname, json.items);
        setItems(json.items);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [pathname]);

  const segments = (pathname || "").split("/").filter(Boolean);
  if (segments.length === 0) return null;
  const home = segments[0] === "portal" ? "/portal/dashboard" : "/admin/dashboard";

  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1.5 text-slate-500">
        <li>
          <Link href={home} className="flex items-center gap-1.5 rounded-md px-1.5 py-1 font-medium text-slate-500 hover:bg-brand-50 hover:text-brand-700">
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
        </li>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              <ChevronRight className="h-3.5 w-3.5 text-slate-300" />
              {last || !item.href ? (
                <span aria-current="page" className="max-w-[60ch] truncate rounded-md px-1.5 py-1 font-medium text-slate-900">
                  {item.label}
                </span>
              ) : (
                <Link href={item.href} className="max-w-[40ch] truncate rounded-md px-1.5 py-1 hover:bg-brand-50 hover:text-brand-700">
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
