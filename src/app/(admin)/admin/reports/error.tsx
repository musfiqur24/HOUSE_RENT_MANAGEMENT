"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/primitives";

export default function ReportsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations();
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50/60 p-6 text-center">
      <p className="font-medium text-red-900">{t("errors.generic")}</p>
      <Button type="button" variant="secondary" className="mt-3" onClick={reset}>
        {t("common.retry")}
      </Button>
    </div>
  );
}
