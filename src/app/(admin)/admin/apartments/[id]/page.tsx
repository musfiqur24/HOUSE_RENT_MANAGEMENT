export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PageTitle, Badge, EmptyState } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { getCurrentUser } from "@/lib/current-user";
import { ensureApartmentAccess, getApartment, getBuilding, getFloor } from "@/modules/properties/repository";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { getTenancyStatement } from "@/modules/payments/service";
import { PaymentSummaryCard } from "@/modules/payments/components/payment-summary-card";
import { TenancyMonthsTable } from "@/modules/payments/components/tenancy-months-table";
import { LedgerStatement } from "@/modules/payments/components/ledger-statement";
import { ApartmentEditDialog } from "@/modules/properties/components/apartment-edit-dialog";
import { ApartmentAccessDialog } from "@/modules/properties/components/apartment-access-dialog";
import { ApartmentDeleteDialog } from "@/modules/properties/components/apartment-delete-dialog";
import { getChargeTypes } from "@/modules/settings/service";
import { formatDateLocalized } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { isObjectId } from "@/lib/utils";
import { History, KeyRound, Pencil, Receipt, Trash2 } from "lucide-react";

export default async function ApartmentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ type?: string; from?: string; to?: string }>;
}) {
  const { id } = await params;
  const filter = await searchParams;
  if (!isObjectId(id)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  let apartment: any = await getApartment(id, user);
  if (!apartment) notFound();
  const [building, floor, tenancies, t, statusT, locale, chargeTypes] = await Promise.all([
    isObjectId(String(apartment.buildingId)) ? getBuilding(String(apartment.buildingId), user) : null,
    isObjectId(String(apartment.floorId)) ? getFloor(String(apartment.floorId), user) : null,
    TenancyModel.find({ apartmentId: apartment._id }).sort({ startDate: -1 }).lean(),
    getTranslations(),
    getTranslations("status"),
    getLocale(),
    getChargeTypes(),
  ]);
  const accessId = `${(floor as any)?.label ? `${(floor as any).label}_` : ""}${apartment.unitCode}`;
  const access = await ensureApartmentAccess(id, accessId, user);
  if (access) apartment = access.apartment;
  const accessPassword = access?.password || "";
  const apartmentCharges: { key?: string; name: string; amount: number }[] = (apartment.chargeTemplate || []).map((charge: any) => ({
    key: charge.key,
    name: charge.name,
    amount: charge.amount || 0,
  }));
  if (!apartmentCharges.some((charge) => charge.key === "HOUSE_RENT")) {
    apartmentCharges.unshift({ key: "HOUSE_RENT", name: "House Rent", amount: apartment.defaultRent || 0 });
  }
  const totalRent = apartmentCharges.reduce((sum, charge) => sum + charge.amount, 0);
  const profileIds = tenancies.map((tenancy: any) => tenancy.tenantProfileId);
  const profiles = await TenantProfileModel.find({ _id: { $in: profileIds } }).select("fullName phone").lean();
  const profileById = new Map(profiles.map((profile: any) => [String(profile._id), profile]));

  const focus = tenancies.find((tenancy: any) => tenancy.status === "ACTIVE") || tenancies[0];
  let statement = null;
  try {
    statement = focus
      ? await getTenancyStatement(String((focus as any)._id), user, {
          type: filter.type || undefined,
          from: filter.from ? new Date(`${filter.from}T00:00:00`) : undefined,
          to: filter.to ? new Date(`${filter.to}T23:59:59`) : undefined,
        })
      : null;
  } catch (error) {
    console.error("[apartments] statement failed for tenancy", String((focus as any)?._id), error);
  }

  return (
    <>
      <PageTitle
        title={apartment.unitCode}
        subtitle={`${(building as any)?.name || ""}${floor ? ` · ${(floor as any).label}` : ""}`}
        action={
          <div className="flex items-center gap-2">
            <Badge tone={apartment.status === "OCCUPIED" ? "red" : apartment.status === "MAINTENANCE" ? "amber" : "green"}>{statusT(apartment.status)}</Badge>
            <ApartmentEditDialog
              apartment={{
                id,
                unitCode: apartment.unitCode,
                defaultRent: apartment.defaultRent || 0,
                bedrooms: apartment.bedrooms ?? 1,
                bathrooms: apartment.bathrooms ?? 1,
                diningRooms: apartment.diningRooms ?? 0,
                drawingRooms: apartment.drawingRooms ?? 0,
                barandas: apartment.barandas ?? 0,
                kitchens: apartment.kitchens ?? 0,
                chargeTemplate: (apartment.chargeTemplate || []).map((charge: any) => ({
                  key: charge.key,
                  name: charge.name,
                  type: charge.type === "VARIABLE" ? "VARIABLE" : "FIXED",
                  amount: charge.amount || 0,
                })),
              }}
              chargeTypes={chargeTypes}
              trigger={<><Pencil className="mr-2 h-4 w-4" /> Edit</>}
            />
            <ApartmentDeleteDialog
              apartmentId={id}
              unitCode={apartment.unitCode}
              redirectTo={`/admin/properties/${String(apartment.buildingId)}`}
              trigger={<><Trash2 className="mr-2 h-4 w-4" /> Delete</>}
            />
          </div>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          {statement ? (
            <>
              <PaymentSummaryCard statement={statement} />
              <AppCard icon={Receipt} title="Statement">
                <div className="space-y-6">
                  <TenancyMonthsTable statement={statement} />
                  <div className="border-t border-card-border pt-5">
                    <LedgerStatement statement={statement} tenancyId={String((focus as any)._id)} filter={filter} />
                  </div>
                </div>
              </AppCard>
            </>
          ) : (
            <AppCard icon={Receipt} title="Statement"><EmptyState title={t("payments.months.noInvoices")} /></AppCard>
          )}
        </div>

        <div className="space-y-5">
          <AppCard icon={KeyRound} title="Tenant portal login">
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">Login ID</span>
                <span className="font-mono font-medium">{accessId}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">Password (admin only)</span>
                <span className="font-mono font-medium">{accessPassword || "Not set"}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-ink-muted">Password updated</span>
                <span className="font-medium">{apartment.accessUpdatedAt ? formatDateLocalized(apartment.accessUpdatedAt, locale) : "Never"}</span>
              </div>
              <p className="text-xs text-ink-muted">Tenants sign in with this ID and password. It rotates automatically when a tenancy ends.</p>
              <ApartmentAccessDialog
                apartmentId={id}
                accessId={accessId}
                trigger={<><KeyRound className="mr-2 h-4 w-4" /> Change password</>}
              />
            </div>
          </AppCard>

          <AppCard icon={Receipt} title="Rent breakdown">
            <ul className="divide-y divide-slate-100 text-sm">
              {apartmentCharges.map((charge, index) => (
                <li key={`${charge.key || charge.name}-${index}`} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate">{charge.name}</span>
                  <span className="shrink-0 tabular-nums">{formatMoney(charge.amount)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 py-1.5 font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(totalRent)}</span>
              </li>
            </ul>
          </AppCard>

          <AppCard icon={History} title={t("tenants.history")}>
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
          </AppCard>
        </div>
      </div>
    </>
  );
}
