export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { getCurrentUser } from "@/lib/current-user";
import { getApartment, getBuilding, getFloor } from "@/modules/properties/repository";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { getTenancyStatement } from "@/modules/payments/service";
import { PaymentSummaryCard } from "@/modules/payments/components/payment-summary-card";
import { TenancyMonthsTable } from "@/modules/payments/components/tenancy-months-table";
import { LedgerStatement } from "@/modules/payments/components/ledger-statement";
import { formatDateLocalized } from "@/lib/format";

export default async function ApartmentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string; from?: string; to?: string }>;
}) {
  const { id } = await params;
  const filter = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const apartment: any = await getApartment(id, user);
  if (!apartment) notFound();
  const [building, floor, tenancies, t, statusT, locale] = await Promise.all([
    getBuilding(String(apartment.buildingId), user),
    getFloor(String(apartment.floorId), user),
    TenancyModel.find({ apartmentId: apartment._id }).sort({ startDate: -1 }).lean(),
    getTranslations(),
    getTranslations("status"),
    getLocale(),
  ]);
  const profileIds = tenancies.map((tenancy: any) => tenancy.tenantProfileId);
  const profiles = await TenantProfileModel.find({ _id: { $in: profileIds } }).select("fullName phone").lean();
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile]));

  const focus = tenancies.find((tenancy: any) => tenancy.status === "ACTIVE") || tenancies[0];
  const statement = focus
    ? await getTenancyStatement(String((focus as any)._id), user, {
        type: filter.type || undefined,
        from: filter.from ? new Date(`${filter.from}T00:00:00`) : undefined,
        to: filter.to ? new Date(`${filter.to}T23:59:59`) : undefined,
      })
    : null;

  return (
    <>
      <PageTitle
        title={`${t("properties.unit")} ${apartment.unitCode}`}
        subtitle={`${(building as any)?.name || ""}${floor ? ` · ${(floor as any).label}` : ""}`}
        action={<Badge tone={apartment.status === "OCCUPIED" ? "red" : apartment.status === "MAINTENANCE" ? "amber" : "green"}>{statusT(apartment.status)}</Badge>}
      />

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          {statement ? (
            <>
              <PaymentSummaryCard statement={statement} />
              <Card>
                <CardContent className="space-y-6">
                  <TenancyMonthsTable statement={statement} />
                  <div className="border-t border-slate-100 pt-5">
                    <LedgerStatement statement={statement} tenancyId={String((focus as any)._id)} filter={filter} />
                  </div>
                </CardContent>
              </Card>
            </>
          ) : (
            <Card><CardContent><EmptyState title={t("payments.months.noInvoices")} /></CardContent></Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader><h2 className="font-semibold">{t("tenants.history")}</h2></CardHeader>
            <CardContent>
              {tenancies.length === 0 ? <EmptyState title={t("common.empty")} /> : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {tenancies.map((tenancy: any) => {
                    const profile: any = profileById.get(String(tenancy.tenantProfileId));
                    return (
                      <li key={String(tenancy._id)} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <Link href={`/admin/tenants/${String(tenancy._id)}`} className="block truncate font-medium text-brand-800 hover:underline">
                            {profile?.fullName || "Tenant"}
                          </Link>
                          <p className="text-xs text-slate-500">
                            {formatDateLocalized(tenancy.startDate, locale)} → {tenancy.endDate ? formatDateLocalized(tenancy.endDate, locale) : "…"}
                          </p>
                        </div>
                        <Badge tone={tenancy.status === "ACTIVE" ? "green" : "slate"}>{statusT(tenancy.status)}</Badge>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
