"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, Building2, CalendarDays, Home, Lock, Phone, Users } from "lucide-react";
import { loginAction } from "@/modules/auth/actions";
import { Button, Input, Label } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const WEEK = [
  { day: "Sun", date: 22 },
  { day: "Mon", date: 23 },
  { day: "Tue", date: 24 },
  { day: "Wed", date: 25 },
  { day: "Thu", date: 26 },
  { day: "Fri", date: 27 },
  { day: "Sat", date: 28 },
];

const AVATARS = ["AR", "MK", "SN", "JH"];
const AVATAR_COLORS = ["#16795c", "#5b9f86", "#8dbda9", "#0d5742"];

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, null);

  return (
    <div className="relative grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-white/70 bg-white shadow-[0_30px_80px_-30px_rgba(13,87,66,0.35)] lg:grid-cols-[1.02fr_1fr]">
      {/* Form panel */}
      <section className="flex flex-col justify-center gap-10 bg-gradient-to-br from-white via-brand-50/50 to-brand-100/70 p-6 sm:p-10 lg:p-12">
        <Link href="/" className="flex flex-col items-center gap-4 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-600/25 sm:h-20 sm:w-20">
            <Home className="h-8 w-8 sm:h-10 sm:w-10" />
          </span>
          <span className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            Rent <span className="text-brand-700">Manager</span>
          </span>
        </Link>

        <div className="mx-auto w-full max-w-sm">
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage buildings, tenants, rent and payments from one place.
            </p>
          </div>

          <form action={action} className="mt-8 space-y-4">
            <div>
              <Label htmlFor="phone" className="text-slate-600">Phone number</Label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  autoComplete="username"
                  required
                  placeholder="01XXXXXXXXX"
                  className="rounded-xl border-transparent bg-white/90 py-3 pl-10 shadow-sm ring-1 ring-slate-200/80 focus:ring-brand-500"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="password" className="text-slate-600">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="Your password"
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
              {pending ? "Signing in..." : "Sign in"}
              {!pending && <ArrowRight className="ml-2 h-4 w-4" />}
            </Button>
          </form>
        </div>
      </section>

      {/* Visual panel */}
      <aside className="relative hidden overflow-hidden bg-brand-900 lg:block">
        <div className="absolute inset-0 bg-[linear-gradient(155deg,#0f6b51_0%,#16795c_42%,#0a4636_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_18%,rgba(185,216,202,0.38),transparent_50%),radial-gradient(circle_at_12%_88%,rgba(220,235,228,0.18),transparent_45%)]" />
        <div className="absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,0.6)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.6)_1px,transparent_1px)] [background-size:38px_38px]" />

        {/* Sun ring */}
        <div className="absolute -right-20 -top-16 h-72 w-72 rounded-full border border-white/15" />
        <div className="absolute -right-8 -top-4 h-48 w-48 animate-[pulse_7s_ease-in-out_infinite] rounded-full bg-gradient-to-br from-brand-200/30 via-brand-300/10 to-transparent blur-md" />

        {/* Architectural arches */}
        <div className="absolute bottom-0 left-1/2 h-60 w-80 -translate-x-1/2 rounded-t-full bg-brand-300/10 blur-3xl" />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-center gap-3 pb-0 opacity-90">
          <Arch className="h-36 w-20 opacity-60" rows={3} />
          <Arch className="h-56 w-28" rows={5} />
          <Arch className="h-44 w-20 opacity-75" rows={4} />
          <Arch className="h-64 w-24 opacity-95" rows={6} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-px bg-white/15" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-brand-900/80 to-transparent" />

        {/* Decorative markers */}
        <span className="absolute left-9 top-12 h-1.5 w-1.5 rounded-full bg-white/40" />
        <span className="absolute left-14 top-12 h-1.5 w-1.5 rounded-full bg-white/20" />
        <span className="absolute right-12 top-1/3 h-1 w-10 bg-white/20" />
        <div className="absolute right-8 top-[30%] flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white/80 shadow-lg backdrop-blur-xl">
          <Building2 className="h-5 w-5" />
        </div>

        {/* Week card */}
        <div className="absolute left-7 top-[17%] w-64 -rotate-3 rounded-2xl border border-white/15 bg-white/10 p-4 text-white shadow-2xl backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium">
              <CalendarDays className="h-4 w-4 text-brand-200" />
              December
            </span>
            <span className="text-[10px] uppercase tracking-wide text-white/50">This week</span>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEK.map((d) => (
              <div key={d.day}>
                <p className="text-[10px] text-white/50">{d.day}</p>
                <p
                  className={
                    d.date === 25
                      ? "mx-auto mt-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-semibold text-brand-800"
                      : "mt-1 text-xs font-medium text-white/85"
                  }
                >
                  {d.date}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Tenants card */}
        <div className="absolute inset-x-7 bottom-7 flex items-center gap-3 rounded-2xl bg-white/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex -space-x-2">
            {AVATARS.map((a, i) => (
              <span
                key={a}
                className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-semibold text-white"
                style={{ backgroundColor: AVATAR_COLORS[i] }}
              >
                {a}
              </span>
            ))}
            <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-brand-50 text-[10px] font-semibold text-brand-700">
              +12
            </span>
          </div>
          <div>
            <p className="text-sm font-medium text-slate-900">Active tenants</p>
            <p className="text-xs text-slate-500">24 tenants across 3 buildings</p>
          </div>
          <Users className="ml-auto h-4 w-4 text-brand-600" />
        </div>
      </aside>
    </div>
  );
}

function Arch({ className, rows }: { className?: string; rows: number }) {
  return (
    <div className={cn("relative rounded-t-full border border-white/20 bg-gradient-to-b from-white/15 to-white/[0.03]", className)}>
      <div className="absolute inset-x-2 bottom-4 top-12 grid grid-cols-2 gap-2">
        {Array.from({ length: rows * 2 }).map((_, i) => (
          <span
            key={i}
            className="rounded-[3px] border border-white/15 bg-white/15"
            style={{ opacity: 0.4 + (i % 4) * 0.12 }}
          />
        ))}
      </div>
    </div>
  );
}
