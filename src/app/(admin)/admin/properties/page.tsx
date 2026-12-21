export const dynamic = "force-dynamic";
import { Badge, Card, CardContent, CardHeader, EmptyState, PageTitle } from "@/components/ui/primitives";
import { listBuildings } from "@/modules/properties/repository";
import Link from "next/link";
import { CreateBuildingForm } from "@/modules/properties/components/create-building-form";
import { getCurrentUser } from "@/lib/current-user";
import { listAdmins } from "@/modules/admins/service";
import { redirect } from "next/navigation";


export default async function PropertiesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const buildings = await listBuildings(user);
  const admins = user.role === "SUPER_ADMIN" ? await listAdmins() : [];
  const adminMap = new Map<string, string>(admins.map((a) => [String(a._id), a.name]));
  return (
    <>
      <PageTitle title="Properties" subtitle="Buildings, floors and apartments" />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div>
          {buildings.length === 0 ? (
            <EmptyState title="No buildings yet" description="Add your first building to get started." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {buildings.map((b: any) => (
                <Link key={String(b._id)} href={`/admin/properties/${b._id}`} className="block">
                  <Card className="h-full transition hover:border-brand-300 hover:shadow">
                    <CardHeader>
                      <h2 className="font-semibold text-slate-900">{b.name}</h2>
                      <p className="mt-1 text-sm text-slate-600">{b.address || "No address"}</p>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="green">Active</Badge>
                        {adminMap.get(String(b.ownerId)) && <Badge tone="blue">Admin: {adminMap.get(String(b.ownerId))}</Badge>}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
        <Card>
          <CardHeader><h2 className="font-semibold">Add building</h2></CardHeader>
          <CardContent>
            <CreateBuildingForm
              admins={user.role === "SUPER_ADMIN" ? admins.map((a) => ({ id: String(a._id), name: a.name, phone: a.phone })) : undefined}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
