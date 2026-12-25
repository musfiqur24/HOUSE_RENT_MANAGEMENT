"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  body?: string;
  titleKey?: string;
  bodyKey?: string;
  params?: Record<string, string | number>;
  link: string | null;
  isRead: boolean;
  createdAt: string;
};

type Props = { role: "ADMIN" | "SUPER_ADMIN" | "TENANT" };

function groupByDay(items: NotificationItem[]) {
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86_400_000).toDateString();
  const groups: Record<string, NotificationItem[]> = {};
  for (const item of items) {
    const date = new Date(item.createdAt).toDateString();
    const key = date === today ? "today" : date === yesterday ? "yesterday" : "earlier";
    (groups[key] ||= []).push(item);
  }
  return groups;
}

/**
 * Bell with unread count, dropdown on desktop and full sheet on mobile.
 * Polls every 25s (paused while the tab is hidden) so WebSocket/push can be
 * added later behind the same API.
 */
export function NotificationBell({ role }: Props) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (skip = 0) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/notifications?limit=15&skip=${skip}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setUnread(data.unread);
      setItems((previous) => (skip === 0 ? data.items : [...previous, ...data.items]));
      setHasMore(data.items.length === 15);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 25_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && panelRef.current && !panelRef.current.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const markRead = async (id: string) => {
    setPendingId(id);
    try {
      await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      setItems((previous) => previous.map((item) => (item.id === id ? { ...item, isRead: true } : item)));
      setUnread((value) => Math.max(0, value - 1));
    } finally {
      setPendingId(null);
    }
  };

  const markAll = async () => {
    await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true }) });
    setItems((previous) => previous.map((item) => ({ ...item, isRead: true })));
    setUnread(0);
  };

  const openItem = async (item: NotificationItem) => {
    if (!item.isRead) await markRead(item.id);
    if (item.link) {
      setOpen(false);
      router.push(item.link);
    }
  };

  const message = (item: NotificationItem, kind: "title" | "body") => {
    const key = kind === "title" ? item.titleKey : item.bodyKey;
    if (key && t.has(key as never)) return t(key as never, item.params as never);
    return (kind === "title" ? item.title : item.body) || "";
  };
  const groups = groupByDay(items);
  const allHref = role === "TENANT" ? "/portal/notifications" : "/admin/notifications";

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
        aria-label={t("notifications.bell")}
        aria-expanded={open}
        className="relative rounded-lg p-2 text-white/80 transition hover:bg-white/10"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-amber-950">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <>
          <button className="fixed inset-0 z-40 cursor-default bg-slate-950/20 sm:hidden" aria-label={t("common.close")} onClick={() => setOpen(false)} />
          <div
            role="dialog"
            aria-label={t("notifications.title")}
            className="fixed inset-x-0 top-14 z-50 max-h-[75vh] overflow-y-auto rounded-b-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[22rem] sm:rounded-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur">
              <div>
                <p className="text-sm font-semibold">{t("notifications.title")}</p>
                {unread > 0 && <p className="text-xs text-slate-500">{t("notifications.unread", { count: unread })}</p>}
              </div>
              <button type="button" onClick={markAll} disabled={unread === 0} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 disabled:opacity-40">
                <CheckCheck className="h-3.5 w-3.5" /> {t("notifications.markAll")}
              </button>
            </div>

            {items.length === 0 && !loading && <p className="px-4 py-8 text-center text-sm text-slate-500">{t("notifications.empty")}</p>}

            {(["today", "yesterday", "earlier"] as const).map((group) => {
              if (!groups[group]?.length) return null;
              return (
                <div key={group}>
                  <p className="px-4 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group === "today" ? t("notifications.today") : group === "yesterday" ? t("notifications.yesterday") : t("notifications.earlier")}
                  </p>
                  {groups[group].map((item) => (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => void openItem(item)}
                      onKeyDown={(event) => (event.key === "Enter" || event.key === " ") && void openItem(item)}
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-3 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-slate-50",
                        !item.isRead && "bg-brand-50/60"
                      )}
                    >
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", item.isRead ? "bg-slate-200" : "bg-brand-600")} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{message(item, "title")}</span>
                        {message(item, "body") && <span className="mt-0.5 block text-xs text-slate-600">{message(item, "body")}</span>}
                        <span className="mt-1 block text-[11px] text-slate-400">{new Date(item.createdAt).toLocaleString()}</span>
                      </span>
                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void markRead(item.id);
                          }}
                          disabled={pendingId === item.id}
                          className="shrink-0 rounded-md p-1 text-brand-700 hover:bg-brand-100"
                          aria-label={t("notifications.markRead")}
                        >
                          {pendingId === item.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 px-4 py-3">
              {hasMore ? (
                <button type="button" onClick={() => void load(items.length)} className="text-xs font-medium text-brand-700">
                  {t("notifications.loadMore")}
                </button>
              ) : <span />}
              <Link href={allHref} onClick={() => setOpen(false)} className="text-xs font-medium text-brand-700">
                {t("notifications.viewAll")}
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
