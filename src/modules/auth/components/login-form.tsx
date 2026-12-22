"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, AtSign, CalendarDays, Home, Lock, Users } from "lucide-react";
import { loginAction } from "@/modules/auth/actions";
import { Button, Input, Label } from "@/components/ui/primitives";
import { localeTag } from "@/lib/format";

const AVATARS = ["AR", "MK", "SN", "JH"];
const AVATAR_COLORS = ["#16795c", "#5b9f86", "#8dbda9", "#0d5742"];

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);
  const t = useTranslations("auth");
  const locale = useLocale();

  const today = new Date();
  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    return date;
  });
  const monthLabel = new Intl.DateTimeFormat(localeTag(locale), { month: "long" }).format(today);
  const weekday = (date: Date) => new Intl.DateTimeFormat(localeTag(locale), { weekday: "short" }).format(date);

  return (
    <div className="relative grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-white/70 bg-white shadow-[0_30px_80px_-30px_rgba(13,87,66,0.35)] lg:grid-cols-[1.02fr_1fr]">
      {/* Form panel */}
      <section className="flex flex-col justify-center gap-10 bg-gradient-to-br from-white via-amber-50/70 to-amber-100/50 p-6 sm:p-10 lg:p-12">
        <Link href="/" className="flex flex-col items-center gap-4 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/25 sm:h-20 sm:w-20">
            <Home className="h-8 w-8 sm:h-10 sm:w-10" />
          </span>
          <span className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            {t("signIn")}
          </span>
        </Link>

        <div className="mx-auto w-full max-w-sm">
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("title")}</h1>
            <p className="mt-1 text-sm text-slate-600">{t("subtitle")}</p>
          </div>

          <form action={action} className="mt-8 space-y-4">
            <div>
              <Label htmlFor="identifier" className="text-slate-600">{t("identifier")}</Label>
              <div className="relative">
                <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  required
                  placeholder={t("identifierPlaceholder")}
                  className="rounded-xl border-transparent bg-white/90 py-3 pl-10 shadow-sm ring-1 ring-slate-200/80 focus:ring-brand-500"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="password" className="text-slate-600">{t("password")}</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder={t("passwordPlaceholder")}
                  className="rounded-xl border-transparent bg-white/90 py-3 pl-10 shadow-sm ring-1 ring-slate-200/80 focus:ring-brand-500"
                />
              </div>
            </div>

            {state && !state.ok && (
              <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-100">{state.error}</p>
            )}

            <Button
              type="submit"
              className="w-full rounded-xl bg-brand-600 py-3 text-base shadow-lg shadow-brand-600/20 hover:bg-brand-700"
              disabled={pending}
            >
              {pending ? t("signingIn") : t("signIn")}
              {!pending && <ArrowRight className="ml-2 h-4 w-4" />}
            </Button>
          </form>
        </div>
      </section>

      {/* Visual panel */}
      <aside className="relative hidden overflow-hidden bg-brand-900 lg:block">
        <div className="absolute inset-0 bg-[url('/login-city.webp')] bg-cover bg-[position:center_58%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#332d14]/85 via-[#332d14]/10 to-[#332d14]/20" />
        <div className="absolute inset-0 ring-1 ring-inset ring-white/10" />

        {/* Week card */}
        <div className="absolute left-6 top-6 w-60 rounded-2xl border border-white/20 bg-[#332d14]/45 p-4 text-white shadow-2xl backdrop-blur-md">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium">
              <CalendarDays className="h-4 w-4 text-amber-200" />
              {monthLabel}
            </span>
            <span className="text-[10px] uppercase tracking-wide text-white/50">{t("thisWeek")}</span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {week.map((date) => {
              const isToday = date.toDateString() === today.toDateString();
              return (
                <div key={date.toISOString()}>
                  <p className="text-[10px] text-white/50">{weekday(date)}</p>
                  <p
                    className={
                      isToday
                        ? "mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-semibold text-brand-800"
                        : "mt-1 text-xs font-medium text-white/85"
                    }
                  >
                    {date.getDate()}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tenants footer */}
        <div className="absolute inset-x-0 bottom-0 border-t border-white/10 bg-[#26240f]/65 px-7 py-5 backdrop-blur-md">
          <div className="flex items-center gap-3 text-white">
            <div className="flex -space-x-2">
              {AVATARS.map((avatar, index) => (
                <span
                  key={avatar}
                  className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#26240f] text-[10px] font-semibold text-white"
                  style={{ backgroundColor: AVATAR_COLORS[index] }}
                >
                  {avatar}
                </span>
              ))}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium">{t("activeTenants")}</p>
              <p className="text-xs text-white/60">{t("tenantsSummary")}</p>
            </div>
            <Users className="ml-auto h-4 w-4 text-amber-200" />
          </div>
        </div>
      </aside>
    </div>
  );
}
