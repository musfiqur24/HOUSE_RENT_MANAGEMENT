export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/ui/primitives";
import { getCurrentUser } from "@/lib/current-user";
import { REPORT_LIST } from "@/modules/reports/definitions";
import { FileBarChart, ChevronRight } from "lucide-react";

export default async function ReportsHubPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "TENANT") redirect("/portal/dashboard");
  const t = await getTranslations();

  return (
    <>
      <PageTitle title={t("reports.title")} subtitle={t("reports.subtitle")} />
      <p className="mb-4 text-sm text-slate-500">{t("reports.hubHint")}</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REPORT_LIST.map((report) => (
          <Link
            key={report.id}
            href={`/admin/reports/${report.id}`}
            className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 group-hover:bg-brand-100">
              <FileBarChart className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-900">{t(report.titleKey as never)}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-brand-600" />
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-slate-500">{t(report.descriptionKey as never)}</span>
            </span>
          </Link>
        ))}
      </div>
    </>
  );
}
