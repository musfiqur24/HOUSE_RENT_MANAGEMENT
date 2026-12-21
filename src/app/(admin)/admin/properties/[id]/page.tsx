export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { getBuilding, listApartments, listFloors } from "@/modules/properties/repository";
import { CreateFloorForm } from "@/modules/properties/components/create-floor-form";
import { BulkGenerateForm, CreateApartmentForm } from "@/modules/properties/components/apartment-forms";
import { getCurrentUser } from "@/lib/current-user";
import { cn } from "@/lib/utils";


export default async function BuildingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const building = await getBuilding(id, user);
  if (!building) notFound();
  const [floors, apartments] = await Promise.all([listFloors(id, user), listApartments({ buildingId: id }, user)]);

  const tone = (status: string) => status === "OCCUPIED" ? "red" : status === "MAINTENANCE" ? "amber" : "green";

  return (
    <>
      <PageTitle title={(building as any).name} subtitle={(building as any).address || "Building details"} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {floors.length === 0 ? <EmptyState title="No floors yet" description="Add a floor then create apartments." /> : null}
          {floors.map((floor: any) => {
            const units = apartments.filter((a: any) => String(a.floorId) === String(floor._id));
            return (
              <Card key={String(floor._id)}>
                <CardHeader className="flex items-center justify-between">
                  <h2 className="font-semibold">Floor: {floor.label}</h2>
                  <Badge>{units.length} units</Badge>
                </CardHeader>
                <CardContent>
                  {units.length === 0 ? <p className="text-sm text-slate-500">No apartments on this floor.</p> : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {units.map((a: any) => (
                        <div key={String(a._id)} className={cn("rounded-xl border p-3", a.status === "OCCUPIED" ? "border-red-200 bg-red-50" : a.status === "MAINTENANCE" ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50")}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-semibold">{a.unitCode}</span>
                            <Badge tone={tone(a.status) as any}>{a.status}</Badge>
                          </div>
                          <p className="mt-2 text-xs text-slate-600">{a.bedrooms} bed · {a.bathrooms} bath {a.sizeSqft ? `· ${a.sizeSqft} sqft` : ""}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  <details className="mt-4 rounded-lg border border-slate-200 p-3">
                    <summary className="cursor-pointer text-sm font-medium text-slate-700">Add apartments to this floor</summary>
                    <div className="mt-3 space-y-4">
                      <BulkGenerateForm buildingId={id} floorId={String(floor._id)} />
                      <div className="border-t border-slate-100 pt-4">
                        <CreateApartmentForm buildingId={id} floorId={String(floor._id)} />
                      </div>
                    </div>
                  </details>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <div className="space-y-5">
          <Card>
            <CardHeader><h2 className="font-semibold">Add floor</h2></CardHeader>
            <CardContent><CreateFloorForm buildingId={id} /></CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
