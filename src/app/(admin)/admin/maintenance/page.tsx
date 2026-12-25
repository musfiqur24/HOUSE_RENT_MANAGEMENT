export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import Link from "next/link";
import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/current-user";
import { listMaintenanceRequests } from "@/modules/maintenance/service";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { PageTitle, Badge, EmptyState } from "@/components/ui/primitives";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { AppCard } from "@/components/ui/app-card";
import { Wrench } from "lucide-react";
import { getTranslations, getLocale } from "next-intl/server";
import { formatDateTimeDhaka } from "@/lib/format";

const STATUS_TONE: Record<string, "green" | "amber" | "blue" | "slate"> = {
  PENDING: "amber",
  APPROVED: "blue",
  ONGOING: "amber",
  COMPLETED: "green",
};
const STATUSES = ["PENDING", "APPROVED", "ONGOING", "COMPLETED"] as const;

export default async function AdminMaintenancePage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const statusFilter = query.status || "";
  const [t, statusT, locale] = await Promise.all([getTranslations("maintenance"), getTranslations("status"), getLocale()]);
  const all = await listMaintenanceRequests(user);
  const pendingCount = all.filter((request) => request.status === "PENDING").length;
  const rows = statusFilter ? all.filter((request) => request.status === statusFilter) : all;

  await connectDB();
  const tenancyIds = [...new Set(rows.map((request) => String(request.tenancyId)))];
  const tenancies = tenancyIds.length
    ? await TenancyModel.find({ _id: { $in: tenancyIds } }).select("tenantProfileId apartmentId").lean()
    : [];
  const profiles = tenancies.length
    ? await TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy) => tenancy.tenantProfileId) } }).select("fullName").lean()
    : [];
  const apartments = tenancies.length
    ? await ApartmentModel.find({ _id: { $in: tenancies.map((tenancy) => tenancy.apartmentId) } }).select("unitCode").lean()
    : [];
  const tenancyById = new Map(tenancies.map((tenancy) => [String(tenancy._id), tenancy]));
  const profileById = new Map(profiles.map((profile) => [String(profile._id), profile.fullName]));
  const unitById = new Map(apartments.map((apartment) => [String(apartment._id), apartment.unitCode]));
  const tenantOf = (request: (typeof rows)[number]) => {
    const tenancy = tenancyById.get(String(request.tenancyId));
    return tenancy ? profileById.get(String(tenancy.tenantProfileId)) || "Tenant" : "Tenant";
  };
  const unitOf = (request: (typeof rows)[number]) => {
    const tenancy = tenancyById.get(String(request.tenancyId));
    return tenancy ? unitById.get(String(tenancy.apartmentId)) || "—" : "—";
  };

  return (
    <>
      <PageTitle title={t("title")} subtitle={t("adminSubtitle")} />
      <AppCard
        title={t("title")}
        icon={Wrench}
        className="mb-4"
        action={
          <Link href="/admin/maintenance?status=PENDING" className="text-xs font-medium text-brand-700 hover:underline">
            {t("pendingReview")} ({pendingCount})
          </Link>
        }
      >
        <form method="get" className="flex flex-wrap items-center gap-2">
          <AutoSubmitSelect name="status" defaultValue={statusFilter}>
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>{statusT(value as never)}</option>
            ))}
          </AutoSubmitSelect>
          <button type="submit" className="min-h-9 rounded-xl bg-[#1F2937] px-4 text-sm font-medium text-white hover:bg-[#111827]">Search</button>
          {statusFilter && (
            <Link href="/admin/maintenance" className="text-xs text-brand-700 hover:underline">Reset</Link>
          )}
        </form>
      </AppCard>

      {rows.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <div className="space-y-3">
          {rows.map((request) => (
            <Link key={String(request._id)} href={`/admin/maintenance/${String(request._id)}`} className="block">
              <AppCard title={request.title} icon={Wrench} action={<Badge tone={STATUS_TONE[request.status] || "slate"}>{statusT(request.status as never)}</Badge>}>
                <p className="text-sm text-slate-600">
                  {tenantOf(request)} · {unitOf(request)} · {formatDateTimeDhaka(request.createdAt, locale)}
                </p>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{request.description}</p>
              </AppCard>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
