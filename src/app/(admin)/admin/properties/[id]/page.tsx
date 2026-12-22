export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { getBuilding, listApartments, listFloors } from "@/modules/properties/repository";
import { CreateFloorForm } from "@/modules/properties/components/create-floor-form";
import { BulkGenerateForm, CreateApartmentForm } from "@/modules/properties/components/apartment-forms";
import { getCurrentUser } from "@/lib/current-user";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";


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
      <PageTitle
        title={(building as any).name}
        subtitle={(building as any).address || "Building details"}
        action={
          <Modal
            title="Add floor"
            description="Floors group the apartments in this building."
            trigger={<><Plus className="mr-2 h-4 w-4" /> Add floor</>}
          >
            <CreateFloorForm buildingId={id} />
          </Modal>
        }
      />

      <div className="space-y-5">
        {floors.length === 0 ? <EmptyState title="No floors yet" description="Add a floor, then create apartments." /> : null}
        {floors.map((floor: any) => {
          const units = apartments.filter((a: any) => String(a.floorId) === String(floor._id));
          return (
            <Card key={String(floor._id)}>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <h2 className="font-semibold">Floor: {floor.label}</h2>
                  <Badge>{units.length} units</Badge>
                </div>
                <Modal
                  title={`Add apartments · ${floor.label}`}
                  description="Bulk-generate units or add a single one."
                  size="lg"
                  triggerVariant="secondary"
                  triggerClassName="min-h-9 px-3 py-1.5 text-xs"
                  trigger={<><Plus className="mr-1.5 h-3.5 w-3.5" /> Add apartments</>}
                >
                  <div className="space-y-6">
                    <BulkGenerateForm buildingId={id} floorId={String(floor._id)} />
                    <div className="border-t border-slate-100 pt-6">
                      <CreateApartmentForm buildingId={id} floorId={String(floor._id)} />
                    </div>
                  </div>
                </Modal>
              </CardHeader>
              <CardContent>
                {units.length === 0 ? <p className="text-sm text-slate-500">No apartments on this floor.</p> : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {units.map((a: any) => (
                      <Link key={String(a._id)} href={`/admin/apartments/${String(a._id)}`} className={cn("rounded-xl border p-3 transition hover:-translate-y-0.5 hover:shadow-sm", a.status === "OCCUPIED" ? "border-red-200 bg-red-50" : a.status === "MAINTENANCE" ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50")}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-sm font-semibold">{a.unitCode}</span>
                          <Badge tone={tone(a.status) as any}>{a.status}</Badge>
                        </div>
                        <p className="mt-2 text-xs text-slate-600">{a.bedrooms} bed · {a.bathrooms} bath {a.sizeSqft ? `· ${a.sizeSqft} sqft` : ""}</p>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
