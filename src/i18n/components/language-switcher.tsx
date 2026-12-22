"use client";

import { useLocale } from "next-intl";
import { useTransition } from "react";
import { setLocaleAction } from "../actions";
import { cn } from "@/lib/utils";

/** Compact EN | বাং toggle used in both top bars. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const change = (next: "en" | "bn") => {
    if (next === locale) return;
    startTransition(async () => {
      await setLocaleAction(next);
    });
  };
  return (
    <div
      role="group"
      aria-label="Language"
      className={cn("flex items-center rounded-lg bg-white/10 px-1 text-xs font-medium text-white/90", className)}
    >
      <button
        type="button"
        onClick={() => change("en")}
        aria-pressed={locale === "en"}
        disabled={pending}
        className={cn("rounded-md px-1.5 py-1 transition", locale === "en" ? "bg-white/20 text-white" : "hover:bg-white/10")}
      >
        EN
      </button>
      <span aria-hidden className="px-0.5 text-white/40">|</span>
      <button
        type="button"
        onClick={() => change("bn")}
        aria-pressed={locale === "bn"}
        disabled={pending}
        className={cn("rounded-md px-1.5 py-1 transition", locale === "bn" ? "bg-white/20 text-white" : "hover:bg-white/10")}
        lang="bn"
      >
        বাং
      </button>
    </div>
  );
}
