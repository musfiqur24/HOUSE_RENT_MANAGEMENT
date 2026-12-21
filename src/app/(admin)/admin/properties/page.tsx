export const dynamic = "force-dynamic";
import { Badge, Card, CardContent, CardHeader, EmptyState, PageTitle } from "@/components/ui/primitives";
import { listBuildings } from "@/modules/properties/repository";
import Link from "next/link";
import { CreateBuildingForm } from "@/modules/properties/components/create-building-form";


export default async function PropertiesPage() {
  const buildings = await listBuildings();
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
                      <Badge tone="green">Active</Badge>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
        <Card>
          <CardHeader><h2 className="font-semibold">Add building</h2></CardHeader>
          <CardContent><CreateBuildingForm /></CardContent>
        </Card>
      </div>
    </>
  );
}
