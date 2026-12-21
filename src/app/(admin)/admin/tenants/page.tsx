export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { listTenancies, listTenantProfiles } from "@/modules/tenancies/repository";
import { listApartments } from "@/modules/properties/repository";
import { getCurrentUser } from "@/lib/current-user";
import { listAdmins } from "@/modules/admins/service";
import { redirect } from "next/navigation";
import Link from "next/link";


export default async function TenantsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [tenancies, apartments, profiles] = await Promise.all([
    listTenancies({}, user),
    listApartments({}, user),
    listTenantProfiles(user),
  ]);
  const adminMap = new Map<string, string>(
    (user.role === "SUPER_ADMIN" ? await listAdmins() : []).map((a) => [String(a._id), a.name])
  );
  const apartmentMap = new Map<string, any>(apartments.map((a: any) => [String(a._id), a]));
  const profileMap = new Map<string, any>(profiles.map((p: any) => [String(p._id), p]));
  const vacantApartments = apartments.filter((a: any) => a.status === "VACANT");
  const { AssignTenancyForm } = await import("@/modules/tenancies/components/assign-tenancy-form");

  return (
    <>
      <PageTitle title="Tenants & tenancies" subtitle="Assign tenants to apartments and manage move-outs" />
      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div>
          {tenancies.length === 0 ? (
            <EmptyState title="No tenancies yet" description="Assign a tenant to an apartment to get started." />
          ) : (
            <div className="space-y-3">
              {tenancies.map((t: any) => {
                const apartment = apartmentMap.get(String(t.apartmentId));
                const profile = profileMap.get(String(t.tenantProfileId));
                return (
                  <Link key={String(t._id)} href={`/admin/tenants/${t._id}`} className="block">
                    <Card className="transition hover:border-brand-300">
                      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{profile?.fullName || "Tenant"}</span>
                            <Badge tone={t.status === "ACTIVE" ? "green" : "slate"}>{t.status}</Badge>
                          </div>
                          <p className="mt-1 text-sm text-slate-600">
                            {apartment?.unitCode || "Unit"} · {profile?.phone || ""} · Started {new Date(t.startDate).toLocaleDateString()}
                          </p>
                          {adminMap.get(String(t.ownerId)) && (
                            <p className="mt-1 text-xs font-medium text-brand-700">Admin: {adminMap.get(String(t.ownerId))}</p>
                          )}
                        </div>
                        <span className="text-sm font-medium text-slate-900">{(t.monthlyRent / 100).toFixed(2)}/mo</span>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
        <Card>
          <CardHeader><h2 className="font-semibold">Assign a tenant</h2></CardHeader>
          <CardContent>
            {vacantApartments.length === 0 ? (
              <EmptyState title="No vacant apartments" description="Create apartments in Properties first." />
            ) : (
              <AssignTenancyForm apartments={vacantApartments.map((a: any) => ({ id: String(a._id), code: a.unitCode, rent: ((a.defaultRent || 0) / 100).toFixed(2) }))} />
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
