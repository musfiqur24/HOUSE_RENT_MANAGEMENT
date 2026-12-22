export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, Badge, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { listTenancies, listTenantProfiles } from "@/modules/tenancies/repository";
import { listApartments } from "@/modules/properties/repository";
import { getCurrentUser } from "@/lib/current-user";
import { listAdmins } from "@/modules/admins/service";
import { AssignTenancyForm } from "@/modules/tenancies/components/assign-tenancy-form";
import { redirect } from "next/navigation";
import Link from "next/link";
import { UserPlus } from "lucide-react";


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

  return (
    <>
      <PageTitle
        title="Tenants & tenancies"
        subtitle="Assign tenants to apartments and manage move-outs"
        action={
          vacantApartments.length === 0 ? undefined : (
            <Modal
              title="Assign a tenant"
              description="Create the tenant login and activate the tenancy."
              size="lg"
              trigger={<><UserPlus className="mr-2 h-4 w-4" /> Assign tenant</>}
            >
              <AssignTenancyForm apartments={vacantApartments.map((a: any) => ({ id: String(a._id), code: a.unitCode, rent: ((a.defaultRent || 0) / 100).toFixed(2) }))} />
            </Modal>
          )
        }
      />

      {tenancies.length === 0 ? (
        <EmptyState title="No tenancies yet" description="Assign a tenant to a vacant apartment to get started." />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {tenancies.map((t: any) => {
            const apartment = apartmentMap.get(String(t.apartmentId));
            const profile = profileMap.get(String(t.tenantProfileId));
            return (
              <Link key={String(t._id)} href={`/admin/tenants/${t._id}`} className="block">
                <Card className="h-full transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg">
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold text-slate-900">{profile?.fullName || "Tenant"}</span>
                        <Badge tone={t.status === "ACTIVE" ? "green" : "slate"}>{t.status}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {apartment?.unitCode || "Unit"} · {profile?.phone || ""} · Started {new Date(t.startDate).toLocaleDateString()}
                      </p>
                      {adminMap.get(String(t.ownerId)) && (
                        <p className="mt-1 text-xs font-medium text-brand-700">Admin: {adminMap.get(String(t.ownerId))}</p>
                      )}
                    </div>
                    <span className="shrink-0 text-sm font-medium text-slate-900">{(t.monthlyRent / 100).toFixed(2)}/mo</span>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
