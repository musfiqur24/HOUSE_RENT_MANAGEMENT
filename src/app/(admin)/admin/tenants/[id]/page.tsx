export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { getTenancy, listApartmentHistory, getTenantProfile } from "@/modules/tenancies/repository";
import { getBuilding } from "@/modules/properties/repository";
import { ApartmentModel } from "@/modules/properties/model";
import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/current-user";
import { getTenancyStatement } from "@/modules/payments/service";
import { PaymentSummaryCard } from "@/modules/payments/components/payment-summary-card";
import { TenancyMonthsTable } from "@/modules/payments/components/tenancy-months-table";
import { LedgerStatement } from "@/modules/payments/components/ledger-statement";
import { EndTenancyForm, UpdateLeaseForm } from "@/modules/tenancies/components/tenancy-forms";


export default async function TenantDetailPage({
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
  const tenancy = await getTenancy(id, user);
  if (!tenancy) notFound();
  const [profile, history, statement] = await Promise.all([
    getTenantProfile(String((tenancy as any).tenantProfileId), user),
    listApartmentHistory(String((tenancy as any).apartmentId)),
    getTenancyStatement(id, user, {
      type: filter.type || undefined,
      from: filter.from ? new Date(`${filter.from}T00:00:00`) : undefined,
      to: filter.to ? new Date(`${filter.to}T23:59:59`) : undefined,
    }),
  ]);
  await connectDB();
  const apartment = await ApartmentModel.findById((tenancy as any).apartmentId).lean();
  const building = apartment ? await getBuilding(String((apartment as any).buildingId), user) : null;

  return (
    <>
      <PageTitle
        title={profile?.fullName || "Tenant"}
        subtitle={`${building?.name || ""} · ${apartment?.unitCode || ""}`}
        action={
          (tenancy as any).status === "ACTIVE" ? (
            <div className="flex flex-wrap gap-2">
              <Modal
                title="Update rent"
                description="Schedule a new rent amount from an effective date."
                triggerVariant="secondary"
                trigger="Update rent"
              >
                <UpdateLeaseForm tenancyId={id} currentRentMinor={(tenancy as any).monthlyRent} />
              </Modal>
              <Modal
                title="End tenancy"
                description="This frees the apartment and revokes the tenant's portal access."
                triggerVariant="danger"
                trigger="End tenancy"
              >
                <EndTenancyForm tenancyId={id} />
              </Modal>
            </div>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-5">
          <PaymentSummaryCard statement={statement} />

          <Card>
            <CardContent className="space-y-6">
              <TenancyMonthsTable statement={statement} />
              <div className="border-t border-slate-100 pt-5">
                <LedgerStatement statement={statement} tenancyId={id} filter={filter} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><h2 className="font-semibold">Tenancy</h2></CardHeader>
            <CardContent>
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
            </CardContent>
          </Card>

          <Card>
            <CardHeader><h2 className="font-semibold">Apartment history</h2></CardHeader>
            <CardContent>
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
            </CardContent>
          </Card>
        </div>
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader><h2 className="font-semibold">Tenant profile</h2></CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <Info label="Phone" value={profile?.phone || "—"} />
                <Info label="Email" value={profile?.email || "—"} />
                <Info label="National ID" value={profile?.nationalId ? "••••" + String(profile.nationalId).slice(-4) : "—"} />
                <Info label="Address" value={profile?.address || "—"} />
                <Info label="Emergency" value={profile?.emergencyContact?.name ? `${profile.emergencyContact.name} (${profile.emergencyContact.phone})` : "—"} />
              </div>
            </CardContent>
          </Card>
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
