export const dynamic = "force-dynamic";
import { Badge, Card, CardContent, CardHeader, EmptyState, PageTitle } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { listBuildings } from "@/modules/properties/repository";
import Link from "next/link";
import { CreateBuildingForm } from "@/modules/properties/components/create-building-form";
import { getCurrentUser } from "@/lib/current-user";
import { listAdmins } from "@/modules/admins/service";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";


export default async function PropertiesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const buildings = await listBuildings(user);
  const admins = user.role === "SUPER_ADMIN" ? await listAdmins() : [];
  const adminMap = new Map<string, string>(admins.map((a) => [String(a._id), a.name]));

  return (
    <>
      <PageTitle
        title="Properties"
        subtitle="Buildings, floors and apartments"
        action={
          <Modal
            title="Add building"
            description="Create a new property in your workspace."
            trigger={<><Plus className="mr-2 h-4 w-4" /> Add building</>}
          >
            <CreateBuildingForm
              admins={user.role === "SUPER_ADMIN" ? admins.map((a) => ({ id: String(a._id), name: a.name, phone: a.phone })) : undefined}
            />
          </Modal>
        }
      />

      {buildings.length === 0 ? (
        <EmptyState title="No buildings yet" description="Use “Add building” to create your first property." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {buildings.map((b: any) => (
            <Link key={String(b._id)} href={`/admin/properties/${b._id}`} className="block">
              <Card className="h-full transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg">
                <CardHeader>
                  <h2 className="font-semibold text-slate-900">{b.name}</h2>
                  <p className="mt-1 text-sm text-slate-500">{b.address || "No address"}</p>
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
    </>
  );
}
