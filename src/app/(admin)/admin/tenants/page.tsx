export const dynamic = "force-dynamic";
import { PageTitle, Badge, EmptyState } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { ViewToggle, resolveView } from "@/components/ui/view-toggle";
import { AssignTenantDialog } from "@/modules/tenancies/components/assign-tenant-dialog";
import { listTenancies, listTenantProfiles } from "@/modules/tenancies/repository";
import { listApartments, listBuildings } from "@/modules/properties/repository";
import { getCurrentUser } from "@/lib/current-user";
import { listAdmins } from "@/modules/admins/service";
import { TenancyRowActions } from "@/modules/tenancies/components/tenancy-row-actions";
import { ClickableCard, ClickableRow } from "@/components/ui/clickable-row";
import { redirect } from "next/navigation";
import Link from "next/link";
import { UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";


export default async function TenantsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const view = resolveView(query.view);
  const [tenancies, apartments, profiles, buildings] = await Promise.all([
    listTenancies({}, user),
    listApartments({}, user),
    listTenantProfiles(user),
    listBuildings(user),
  ]);
  const adminMap = new Map<string, string>(
    (user.role === "SUPER_ADMIN" ? await listAdmins() : []).map((a) => [String(a._id), a.name])
  );
  const apartmentMap = new Map<string, any>(apartments.map((a: any) => [String(a._id), a]));
  const profileMap = new Map<string, any>(profiles.map((p: any) => [String(p._id), p]));
  // One tenant per apartment: occupied units never appear in the assignment list.
  const occupiedApartmentIds = new Set(
    tenancies.filter((tenancy: any) => tenancy.status === "ACTIVE").map((tenancy: any) => String(tenancy.apartmentId))
  );
  const lastEndedByApartment = new Map<string, string>();
  for (const tenancy of tenancies as any[]) {
    if (tenancy.status !== "ENDED" || !tenancy.endDate) continue;
    const key = String(tenancy.apartmentId);
    const existing = lastEndedByApartment.get(key);
    if (!existing || new Date(tenancy.endDate).getTime() > new Date(existing).getTime()) {
      lastEndedByApartment.set(key, new Date(tenancy.endDate).toISOString());
    }
  }
  const vacantApartments = apartments.filter((a: any) => a.status === "VACANT" && !occupiedApartmentIds.has(String(a._id)));
  const apartmentOptions = vacantApartments.map((a: any) => {
    const charges = (a.chargeTemplate || []).map((charge: any) => ({ key: charge.key, name: charge.name, amount: charge.amount || 0 }));
    if (!charges.some((charge: any) => charge.key === "HOUSE_RENT")) {
      charges.unshift({ key: "HOUSE_RENT", name: "House Rent", amount: a.defaultRent || 0 });
    }
    return { id: String(a._id), code: a.unitCode, buildingId: String(a.buildingId), rent: a.defaultRent || 0, charges, lastTenancyEndDate: lastEndedByApartment.get(String(a._id)) ?? null };
  });
  const buildingOptions = buildings.map((b: any) => ({ id: String(b._id), name: b.name }));

  return (
    <>
      <PageTitle
        title="Tenants & tenancies"
        subtitle="Assign tenants to apartments and manage move-outs"
        action={
          <div className="flex items-center gap-2">
            <ViewToggle view={view} basePath="/admin/tenants" params={{}} />
            {vacantApartments.length === 0 ? null : (
              <AssignTenantDialog buildings={buildingOptions} apartments={apartmentOptions} />
            )}
          </div>
        }
      />

      {tenancies.length === 0 ? (
        <EmptyState title="No tenancies yet" description="Assign a tenant to a vacant apartment to get started." />
      ) : (
        <>
          {view === "table" && (
            <div className="hidden md:block">
              <AppCard title="All tenancies" icon={Users} action={<span className="text-xs text-slate-500">{tenancies.length} records</span>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-ink-muted">
                <tr className="border-b border-card-border">
                  <th className="py-2 pr-3 font-medium">Tenant</th>
                  <th className="px-3 py-2 font-medium">Unit</th>
                  <th className="px-3 py-2 font-medium">Phone</th>
                  <th className="px-3 py-2 font-medium">Started</th>
                  <th className="px-3 py-2 text-right font-medium">Rent / mo</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Admin</th>
                  <th className="py-2 pl-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border/70">
                {tenancies.map((tenancy: any) => {
                  const apartment = apartmentMap.get(String(tenancy.apartmentId));
                  const profile = profileMap.get(String(tenancy.tenantProfileId));
                  return (
                    <ClickableRow key={String(tenancy._id)} href={`/admin/tenants/${String(tenancy._id)}`}>
                      <td className="max-w-44 truncate py-2 pr-3 font-medium">
                        <Link href={`/admin/tenants/${String(tenancy._id)}`} className="hover:underline">{profile?.fullName || "Tenant"}</Link>
                      </td>
                      <td className="px-3 py-2">{apartment?.unitCode || "—"}</td>
                      <td className="px-3 py-2 text-xs">{profile?.phone || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-muted">{new Date(tenancy.startDate).toLocaleDateString()}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{(tenancy.monthlyRent / 100).toFixed(2)}</td>
                      <td className="px-3 py-2"><Badge tone={tenancy.status === "ACTIVE" ? "green" : "slate"}>{tenancy.status}</Badge></td>
                      <td className="px-3 py-2 text-xs text-ink-muted">{adminMap.get(String(tenancy.ownerId)) || "—"}</td>
                      <td className="py-2 pl-3">
                        <TenancyRowActions tenancyId={String(tenancy._id)} active={tenancy.status === "ACTIVE"} />
                      </td>
                    </ClickableRow>
                  );
                })}
              </tbody>
            </table>
          </div>
              </AppCard>
            </div>
          )}
          <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", view === "table" && "md:hidden")}>
          {tenancies.map((tenancy: any) => {
            const apartment = apartmentMap.get(String(tenancy.apartmentId));
            const profile = profileMap.get(String(tenancy.tenantProfileId));
            return (
              <ClickableCard key={String(tenancy._id)} href={`/admin/tenants/${String(tenancy._id)}`} className="h-full min-w-0">
              <AppCard
                key={String(tenancy._id)}
                icon={UserRound}
                title={<Link href={`/admin/tenants/${String(tenancy._id)}`} className="hover:underline">{profile?.fullName || "Tenant"}</Link>}
                action={<Badge tone={tenancy.status === "ACTIVE" ? "green" : "slate"}>{tenancy.status}</Badge>}
                footer={<TenancyRowActions tenancyId={String(tenancy._id)} active={tenancy.status === "ACTIVE"} />}
                className="h-full"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-ink-muted">{apartment?.unitCode || "Unit"} · {profile?.phone || ""}</span>
                  <span className="font-semibold">{(tenancy.monthlyRent / 100).toFixed(2)}/mo</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">Started {new Date(tenancy.startDate).toLocaleDateString()}</p>
                {adminMap.get(String(tenancy.ownerId)) && (
                  <p className="mt-1 text-xs font-medium text-brand-700">Admin: {adminMap.get(String(tenancy.ownerId))}</p>
                )}
              </AppCard>
              </ClickableCard>
            );
          })}
          </div>
        </>
      )}
    </>
  );
}
