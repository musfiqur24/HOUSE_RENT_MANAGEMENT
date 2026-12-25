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
import { EndTenancyDialog } from "@/modules/tenancies/components/tenancy-dialogs";
import { EditTenantProfileDialog } from "@/modules/tenancies/components/edit-tenant-profile-dialog";
import { TenantPasswordField } from "@/modules/tenancies/components/tenant-password-field";
import { TenantAccessToggle } from "@/modules/tenancies/components/tenant-access-toggle";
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
  const tenantUser = tenancy.userId ? await UserModel.findById(String((tenancy as any).userId)).select("name phone email isActive passwordEncrypted").lean() : null;
  // Prefer the multi-file array; fall back to the legacy single `document` field.
  type StoredDocument = { url: string; name?: string; type?: string };
  const tenancyWithDocs = tenancy as typeof tenancy & { documents?: StoredDocument[]; document?: StoredDocument };
  const tenantDocuments: StoredDocument[] = [
    ...(tenancyWithDocs.documents ?? []),
    ...(tenancyWithDocs.document?.url ? [tenancyWithDocs.document] : []),
  ].filter((doc, index, list) => doc?.url && list.findIndex((item) => item?.url === doc.url) === index);
  const profileValues = {
    fullName: profile?.fullName || tenantUser?.name || "",
    phone: profile?.phone || tenantUser?.phone || "",
    email: profile?.email || tenantUser?.email || "",
    nationalId: profile?.nationalId || "",
    address: profile?.address || "",
    occupation: profile?.occupation || "",
    familyMembers: profile?.familyMembers ?? 1,
    emergencyName: profile?.emergencyContact?.name || "",
    emergencyPhone: profile?.emergencyContact?.phone || "",
    emergencyRelation: profile?.emergencyContact?.relation || "",
    notes: profile?.notes || "",
  };

  return (
    <>
      <PageTitle
        title={profile?.fullName || tenantUser?.name || "Tenant"}
        subtitle={`${building?.name || ""} · ${apartment?.unitCode || ""}`}
        action={
          (tenancy as any).status === "ACTIVE" ? <EndTenancyDialog tenancyId={id} /> : undefined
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
          <AppCard icon={UserRound} title="Tenant profile" action={<EditTenantProfileDialog tenancyId={id} profile={profileValues} />}>
              <div className="space-y-3 text-sm">
                <Info label="Full name" value={profileValues.fullName || "—"} />
                <Info label="Phone (login ID)" value={profileValues.phone || "—"} />
                <Info label="Email" value={profileValues.email || "—"} />
                <Info label="National ID" value={profile?.nationalId ? "••••" + String(profile.nationalId).slice(-4) : "—"} />
                <Info label="Address" value={profileValues.address || "—"} />
                <Info label="Occupation" value={profileValues.occupation || "—"} />
                <Info label="Family members" value={profile?.familyMembers ?? "—"} />
                <Info label="Emergency contact" value={profileValues.emergencyName || "—"} />
                <Info label="Emergency phone" value={profileValues.emergencyPhone || "—"} />
                <Info label="Emergency relation" value={profileValues.emergencyRelation || "—"} />
                <Info label="Notes" value={profileValues.notes || "—"} />
                <Info label="Account status" value={tenantUser ? (tenantUser.isActive === false ? "Inactive" : "Active") : "—"} />
                <TenantPasswordField tenancyId={id} hasPassword={Boolean(tenantUser?.passwordEncrypted)} />
              </div>
              <div className="mt-3">
                <TenantAccessToggle tenancyId={id} isActive={tenantUser?.isActive ?? true} />
              </div>
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="text-xs uppercase tracking-wide text-slate-500">Documents ({tenantDocuments.length})</p>
                {tenantDocuments.length === 0 ? (
                  <p className="mt-1.5 text-sm text-slate-500">No documents uploaded.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {tenantDocuments.map((doc) => {
                      const isImage =
                        (typeof doc.type === "string" && doc.type.startsWith("image/")) || /\.(png|jpe?g|webp|gif)$/i.test(doc.url);
                      return (
                        <li key={doc.url}>
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2.5 rounded-lg border border-slate-100 px-2 py-1.5 hover:bg-slate-50"
                          >
                            {isImage ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={doc.url} alt="" className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover" />
                            ) : (
                              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <FileText className="h-4 w-4" aria-hidden />
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-slate-800">{doc.name ?? "document"}</span>
                              <span className="block text-xs text-brand-700">{isImage ? "Image" : "PDF"} · View</span>
                            </span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}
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
      <div className="mt-0.5 break-words text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}
