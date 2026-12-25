"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  BarChart3,
  Building2,
  CreditCard,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
} from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import { ProfileMenu, type ProfileUser } from "@/components/layout/profile-menu";
import { NotificationBell } from "@/modules/notifications/components/notification-bell";
import { LanguageSwitcher } from "@/i18n/components/language-switcher";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/admin/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/admins", labelKey: "nav.admins", icon: ShieldCheck, roles: ["SUPER_ADMIN"] },
  { href: "/admin/properties", labelKey: "nav.properties", icon: Building2, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/tenants", labelKey: "nav.tenants", icon: Users, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/billing", labelKey: "nav.billing", icon: Receipt, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/payments", labelKey: "nav.payments", icon: CreditCard, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/maintenance", labelKey: "nav.maintenance", icon: Wrench, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/reports", labelKey: "nav.reports", icon: BarChart3, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/announcements", labelKey: "nav.announcements", icon: Megaphone, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/sms", labelKey: "nav.sms", icon: MessageSquare, roles: ["SUPER_ADMIN"] },
  { href: "/admin/audit-log", labelKey: "nav.auditLog", icon: ScrollText, roles: ["ADMIN", "SUPER_ADMIN"] },
  { href: "/admin/settings", labelKey: "nav.settings", icon: Settings, roles: ["SUPER_ADMIN"] },
] as const;

/** Sections that live under another nav entry (apartments belong to properties). */
const EXTRA_MATCHES: Record<string, string[]> = { "/admin/properties": ["/admin/apartments"] };

export function AdminShell({ children, user }: { children: React.ReactNode; user: ProfileUser }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const t = useTranslations();
  const isActive = (href: string) =>
    [href, ...(EXTRA_MATCHES[href] || [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const items = nav.filter((item) => (item.roles as readonly string[]).includes(user.role));

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 bg-brand-700/95 px-4 text-white shadow-sm backdrop-blur lg:px-6">
        <Link href="/admin/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
          <Home className="h-5 w-5" />
          <span className="hidden sm:inline">{t("common.appName")}</span>
        </Link>
        <div className="hidden flex-1 justify-center md:flex">
          <div className="w-full max-w-xl rounded-lg bg-white/10 px-4 py-2 text-sm text-white/70">
            {user.role === "SUPER_ADMIN" ? t("common.workspaceSubtitle") : t("common.adminSubtitle")}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <NotificationBell role={user.role} />
          <ProfileMenu user={user} />
        </div>
      </header>

      <div className="flex">
        <aside
          className={cn(
            "sticky top-14 hidden h-[calc(100vh-3.5rem)] shrink-0 flex-col border-r border-line bg-sidebar transition-[width] duration-300 ease-out lg:flex",
            collapsed ? "w-[4.75rem]" : "w-64"
          )}
        >
          <div className={cn("flex items-center py-3", collapsed ? "justify-center px-2" : "justify-between px-4")}>
            {!collapsed && <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/70">Menu</span>}
            <button
              type="button"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
            {items.map((item) => {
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

        <main className="min-w-0 flex-1 px-4 py-5 pb-24 lg:px-6 lg:py-6 lg:pb-8">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface px-1 py-2 lg:hidden">
        {items.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px]", active ? "text-brand-700" : "text-slate-600")}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
