"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Receipt, CreditCard, Bell, Megaphone, User, LogOut, Home } from "lucide-react";
import { logoutAction } from "@/modules/auth/actions";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/portal/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/portal/invoices", label: "Invoices", icon: Receipt },
  { href: "/portal/payments", label: "Payments", icon: CreditCard },
  { href: "/portal/announcements", label: "Notices", icon: Megaphone },
  { href: "/portal/profile", label: "Profile", icon: User },
];

export function TenantShell({ children, userName }: { children: React.ReactNode; userName: string }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen bg-app">
      <header className="sticky top-0 z-30 bg-brand-700 text-white shadow-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/portal/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
            <Home className="h-5 w-5" />
            <span>My Home</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/portal/notifications" className="rounded-lg p-2 text-white/80 transition hover:bg-white/10" aria-label="Notifications">
              <Bell className="h-5 w-5" />
            </Link>
            <span className="hidden text-sm text-white/90 sm:inline">{userName}</span>
            <form action={logoutAction}>
              <button className="rounded-lg p-2 text-white/80 transition hover:bg-white/10" aria-label="Sign out">
                <LogOut className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 pb-24 sm:py-8">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white px-1 py-2 sm:hidden">
        {nav.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px]", active ? "text-brand-700" : "text-slate-600")}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
