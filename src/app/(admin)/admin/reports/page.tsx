export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageTitle } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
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
      <p className="mb-4 text-sm text-ink-muted">{t("reports.hubHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {REPORT_LIST.map((report) => (
          <Link key={report.id} href={`/admin/reports/${report.id}`} className="group block min-w-0">
            <AppCard
              icon={FileBarChart}
              title={t(report.titleKey as never)}
              action={<ChevronRight className="h-4 w-4 text-white/60 transition group-hover:translate-x-0.5 group-hover:text-brand-700" />}
              className="h-full transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <p className="text-xs leading-relaxed text-ink-muted">{t(report.descriptionKey as never)}</p>
            </AppCard>
          </Link>
        ))}
      </div>
    </>
  );
}
