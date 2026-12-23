export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import { PageTitle, Badge, EmptyState } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { getTenancy, listApartmentHistory, getTenantProfile } from "@/modules/tenancies/repository";
import { getBuilding } from "@/modules/properties/repository";
import { ApartmentModel } from "@/modules/properties/model";
import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/current-user";
import { getTenancyStatement } from "@/modules/payments/service";
import { PaymentSummaryCard } from "@/modules/payments/components/payment-summary-card";
import { TenancyMonthsTable } from "@/modules/payments/components/tenancy-months-table";
import { LedgerStatement } from "@/modules/payments/components/ledger-statement";
import { EditChargesDialog, EndTenancyDialog, UpdateRentDialog } from "@/modules/tenancies/components/tenancy-dialogs";
import { getChargeTypes } from "@/modules/settings/service";
import { UserModel } from "@/modules/auth/model";
import { formatMonthLabel, formatDateLocalized } from "@/lib/format";
import { getLocale } from "next-intl/server";
import { isObjectId, monthKey } from "@/lib/utils";
import { FileText, History, Receipt, TrendingUp, UserRound } from "lucide-react";


export default async function TenantDetailPage({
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
  const tenancy = await getTenancy(id, user);
  if (!tenancy) notFound();
  const [profile, history, statement] = await Promise.all([
    getTenantProfile(String((tenancy as any).tenantProfileId), user),
    isObjectId(String((tenancy as any).apartmentId)) ? listApartmentHistory(String((tenancy as any).apartmentId)) : [],
    getTenancyStatement(id, user, {
      type: filter.type || undefined,
      from: filter.from ? new Date(`${filter.from}T00:00:00`) : undefined,
      to: filter.to ? new Date(`${filter.to}T23:59:59`) : undefined,
    }),
  ]);
  await connectDB();
  const apartment = isObjectId(String((tenancy as any).apartmentId))
    ? await ApartmentModel.findById((tenancy as any).apartmentId).lean()
    : null;
  const building = apartment && isObjectId(String((apartment as any).buildingId)) ? await getBuilding(String((apartment as any).buildingId), user) : null;
  const locale = await getLocale();
  const rentHistory: any[] = [...((tenancy as any).rentHistory || [])].sort((a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime());
  const changerIds = [...new Set(rentHistory.map((entry) => entry.changedBy).filter(Boolean).map(String))];
  const changers = changerIds.length ? await UserModel.find({ _id: { $in: changerIds } }).select("name").lean() : [];
  const changerById = new Map(changers.map((changer) => [String(changer._id), changer.name]));
  const chargeTypes = await getChargeTypes();

  return (
    <>
      <PageTitle
        title={profile?.fullName || "Tenant"}
        subtitle={`${building?.name || ""} · ${apartment?.unitCode || ""}`}
        action={
          (tenancy as any).status === "ACTIVE" ? (
            <div className="flex flex-wrap gap-2">
              <UpdateRentDialog tenancyId={id} currentRentMinor={(tenancy as any).monthlyRent} />
              <EditChargesDialog tenancyId={id} chargeTypes={chargeTypes} currentCharges={((tenancy as any).chargeTemplate || []).map((charge: any) => ({ key: charge.key, name: charge.name, amount: charge.amount, type: charge.type }))} />
              <EndTenancyDialog tenancyId={id} />
            </div>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-5">
          <PaymentSummaryCard statement={statement} />

          <AppCard icon={Receipt} title="Statement">
            <div className="space-y-6">
              <TenancyMonthsTable statement={statement} />
              <div className="border-t border-card-border pt-5">
                <LedgerStatement statement={statement} tenancyId={id} filter={filter} />
              </div>
            </div>
          </AppCard>

          <AppCard icon={FileText} title="Tenancy">
              <div className="grid gap-4 sm:grid-cols-2">
                <Info label="Status" value={<Badge tone={(tenancy as any).status === "ACTIVE" ? "green" : "slate"}>{(tenancy as any).status}</Badge>} />
                <Info label="Start date" value={new Date((tenancy as any).startDate).toLocaleDateString()} />
                <Info label="End date" value={(tenancy as any).endDate ? new Date((tenancy as any).endDate).toLocaleDateString() : "—"} />
                <Info label="Monthly rent" value={`${((tenancy as any).monthlyRent / 100).toFixed(2)}`} />
                <Info label="Deposit" value={`${(((tenancy as any).deposit || 0) / 100).toFixed(2)}`} />
                <Info label="Billing / Due day" value={`${(tenancy as any).billingDay} / ${(tenancy as any).dueDay}`} />
              </div>
              {(tenancy as any).chargeTemplate?.length > 0 && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="mb-2 text-sm font-medium">Recurring charges</p>
                  <div className="flex flex-wrap gap-2">
                    {(tenancy as any).chargeTemplate.map((c: any, i: number) => (
                      <Badge key={i}>{c.name}: {(c.amount / 100).toFixed(2)} ({c.type})</Badge>
                    ))}
                  </div>
                </div>
              )}
              {(tenancy as any).document?.url && (
                <div className="mt-4 border-t border-slate-100 pt-4">
                  <a href={(tenancy as any).document.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-brand-700 hover:underline">
                    <FileText className="h-4 w-4" /> View tenant document ({(tenancy as any).document.name})
                  </a>
                </div>
              )}
          </AppCard>

          <AppCard icon={TrendingUp} title="Rent history">
              {rentHistory.length === 0 ? <EmptyState title="No rent changes yet" /> : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {rentHistory.map((entry, index) => (
                    <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {entry.oldAmount != null ? `${(entry.oldAmount / 100).toFixed(2)} → ` : ""}
                          {((entry.newAmount ?? entry.amount) / 100).toFixed(2)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {entry.changedAt ? formatDateLocalized(entry.changedAt, locale) : ""}
                          {entry.changedBy ? ` · ${changerById.get(String(entry.changedBy)) || "Admin"}` : ""}
                          {entry.note ? ` · ${entry.note}` : ""}
                        </p>
                      </div>
                      <Badge tone="amber">From {formatMonthLabel(monthKey(new Date(entry.effectiveFrom)), locale)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
          </AppCard>

          <AppCard icon={History} title="Apartment history">
              {history.length === 0 ? <EmptyState title="No history" /> : (
                <div className="space-y-2">
                  {history.map((h: any) => (
                    <div key={String(h._id)} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
                      <span>{new Date(h.startDate).toLocaleDateString()} → {h.endDate ? new Date(h.endDate).toLocaleDateString() : "Present"}</span>
                      <Badge tone={h.status === "ACTIVE" ? "green" : "slate"}>{h.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
          </AppCard>
        </div>
        <div className="min-w-0 space-y-5">
          <AppCard icon={UserRound} title="Tenant profile">
              <div className="space-y-2 text-sm">
                <Info label="Phone" value={profile?.phone || "—"} />
                <Info label="Email" value={profile?.email || "—"} />
                <Info label="National ID" value={profile?.nationalId ? "••••" + String(profile.nationalId).slice(-4) : "—"} />
                <Info label="Address" value={profile?.address || "—"} />
                <Info label="Emergency" value={profile?.emergencyContact?.name ? `${profile.emergencyContact.name} (${profile.emergencyContact.phone})` : "—"} />
            </div>
          </AppCard>
        </div>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-0.5 text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}
