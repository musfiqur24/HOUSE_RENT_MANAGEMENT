"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export default function PortalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations();
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50/60 p-6 text-center">
      <AlertTriangle className="mx-auto h-6 w-6 text-red-700" aria-hidden />
      <p className="mt-2 font-medium text-red-900">{t("errors.generic")}</p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="secondary" onClick={reset}>
          {t("common.retry")}
        </Button>
        <Link
          href="/portal/dashboard"
          className="inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium text-red-900 underline-offset-4 hover:underline"
        >
          {t("nav.dashboard")}
        </Link>
      </div>
    </div>
  );
}
