"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, LayoutDashboard, Users, Receipt, CreditCard, Megaphone, Settings, ScrollText, LogOut, Home, MessageSquare } from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/properties", label: "Properties", icon: Building2 },
  { href: "/admin/tenants", label: "Tenants", icon: Users },
  { href: "/admin/billing", label: "Billing", icon: Receipt },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
  { href: "/admin/sms", label: "SMS", icon: MessageSquare },
  { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
  { href: "/admin/audit-log", label: "Audit log", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function AdminShell({ children, userName }: { children: React.ReactNode; userName: string }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-app">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 bg-brand-700 px-4 text-white shadow-sm lg:px-6">
        <Link href="/admin/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
          <Home className="h-5 w-5" />
          <span>Rent Manager</span>
        </Link>
        <div className="hidden flex-1 justify-center md:flex">
          <div className="w-full max-w-xl rounded-lg bg-white/10 px-4 py-2 text-sm text-white/70">Property management dashboard</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-sm text-white/90 sm:inline">{userName}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold" aria-hidden>
            {initials(userName)}
          </span>
          <form action={logoutAction}>
            <button className="rounded-lg p-2 text-white/80 transition hover:bg-white/10" aria-label="Sign out">
              <LogOut className="h-5 w-5" />
            </button>
          </form>
        </div>
      </header>

      <div className="lg:flex">
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-14 lg:flex lg:h-[calc(100vh-3.5rem)] lg:flex-col">
          <nav className="flex-1 space-y-1 overflow-y-auto p-3">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                    active ? "bg-brand-100 text-brand-900" : "text-slate-700 hover:bg-brand-50"
                  )}
                >
                  <Icon className={cn("h-4 w-4", active ? "text-brand-800" : "text-slate-500")} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="border-t border-slate-100 p-4 text-xs text-slate-500">Admin portal</div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-5 pb-24 lg:px-6 lg:py-6 lg:pb-8">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white px-1 py-2 lg:hidden">
        {nav.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px]", active ? "text-brand-700" : "text-slate-600")}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
