"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  CreditCard,
  FolderOpen,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Wrench,
} from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import { NotificationBell } from "@/modules/notifications/components/notification-bell";
import { LanguageSwitcher } from "@/i18n/components/language-switcher";
import { cn } from "@/lib/utils";

const sidebarItems = [
  { href: "/portal/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  { href: "/portal/invoices", labelKey: "nav.invoices", icon: Receipt },
  { href: "/portal/payments", labelKey: "nav.payments", icon: CreditCard },
  { href: "/portal/maintenance", labelKey: "nav.maintenance", icon: Wrench },
  { href: "/portal/announcements", labelKey: "nav.announcements", icon: Megaphone },
  { href: "/portal/documents", labelKey: "nav.documents", icon: FolderOpen },
] as const;

const bottomItems = [
  { href: "/portal/dashboard", labelKey: "nav.home", icon: LayoutDashboard },
  { href: "/portal/invoices", labelKey: "nav.invoices", icon: Receipt },
  { href: "/portal/payments", labelKey: "nav.pay", icon: CreditCard },
  { href: "/portal/announcements", labelKey: "nav.notices", icon: Megaphone },
  { href: "/portal/profile", labelKey: "nav.more", icon: LayoutGrid, badge: true },
] as const;

export function TenantShell({ children, userName, unreadCount = 0 }: { children: React.ReactNode; userName: string; unreadCount?: number }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const t = useTranslations();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const initials = userName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";

  return (
    <div className="min-h-screen bg-app">
      <header className="sticky top-0 z-30 bg-brand-700 text-white shadow-sm">
        <div className="mx-auto flex h-14 w-full items-center justify-between gap-2 px-4 lg:px-6">
          <Link href="/portal/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
            <Home className="h-5 w-5" />
            <span className="hidden sm:inline">{t("common.appName")}</span>
          </Link>
          <div className="flex items-center gap-1.5">
            <LanguageSwitcher />
            <NotificationBell role="TENANT" />
            <Link
              href="/portal/profile"
              title={userName}
              aria-label={t("nav.profileSettings")}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              {initials}
            </Link>
            <form action={logoutAction}>
              <button className="rounded-lg p-2 text-white/80 transition hover:bg-white/10" aria-label={t("common.signOut")}>
                <LogOut className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside
          className={cn(
            "sticky top-14 hidden h-[calc(100vh-3.5rem)] shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-300 ease-out lg:flex",
            collapsed ? "w-[4.75rem]" : "w-64"
          )}
        >
          <div className={cn("flex items-center py-3", collapsed ? "justify-center px-2" : "justify-between px-4")}>
            {!collapsed && <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/70">{t("nav.menu")}</span>}
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? t("common.expand") : t("common.collapse")}
              title={collapsed ? t("common.expand") : t("common.collapse")}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? t(item.labelKey) : undefined}
                  className={cn(
                    "flex items-center rounded-xl py-2.5 text-sm font-medium transition",
                    collapsed ? "justify-center px-2" : "gap-3 px-3",
                    active ? "bg-brand-600 text-white shadow-sm" : "text-ink hover:bg-brand-50 hover:text-brand-800"
                  )}
                >
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-white" : "text-ink/70")} />
                  {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
                </Link>
              );
            })}
          </nav>

          <div className={cn("border-t border-line p-3", collapsed && "flex justify-center")}>
            <form action={logoutAction} className={collapsed ? "" : "w-full"}>
              <button
                type="submit"
                title={t("common.signOut")}
                className={cn(
                  "flex items-center rounded-xl text-sm font-medium text-ink transition hover:bg-red-50 hover:text-red-600",
                  collapsed ? "h-10 w-10 justify-center" : "w-full gap-3 px-3 py-2.5"
                )}
              >
                <LogOut className="h-[18px] w-[18px]" />
                {!collapsed && t("common.signOut")}
              </button>
            </form>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-5 pb-24 sm:py-8 lg:pb-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface px-1 py-2 lg:hidden">
        {bottomItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          const showBadge = "badge" in item && item.badge && unreadCount > 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px]", active ? "text-brand-700" : "text-slate-600")}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {showBadge && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-400 px-0.5 text-[9px] font-bold text-amber-950">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                )}
              </span>
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
