export const dynamic = "force-dynamic";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { PageTitle, Badge, EmptyState } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { getBuilding, listApartments, listFloors } from "@/modules/properties/repository";
import { CreateFloorDialog } from "@/modules/properties/components/create-floor-dialog";
import { FloorRowActions } from "@/modules/properties/components/floor-row-actions";
import { ApartmentTileActions } from "@/modules/properties/components/apartment-tile-actions";
import { apartmentRoomSummary } from "@/modules/properties/labels";
import { AddApartmentDialog } from "@/modules/properties/components/add-apartment-dialog";
import { getChargeTypes } from "@/modules/settings/service";
import { getCurrentUser } from "@/lib/current-user";
import { ClickableCard } from "@/components/ui/clickable-row";
import { cn, isObjectId } from "@/lib/utils";
import { formatMoney } from "@/lib/money";
import { Layers, Plus } from "lucide-react";


export default async function BuildingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const building = await getBuilding(id, user);
  if (!building) notFound();
  const [floors, apartments, chargeTypes] = await Promise.all([
    listFloors(id, user),
    listApartments({ buildingId: id }, user),
    getChargeTypes(),
  ]);


  const tone = (status: string) => status === "OCCUPIED" ? "red" : status === "MAINTENANCE" ? "amber" : "green";

  return (
    <>
      <PageTitle
        title={(building as any).name}
        subtitle={(building as any).address || "Building details"}
        action={<CreateFloorDialog buildingId={id} trigger={<><Plus className="mr-2 h-4 w-4" /> Add floor</>} />}
      />

      <div className="space-y-5">
        {floors.length === 0 ? <EmptyState title="No floors yet" description="Add a floor, then create apartments." /> : null}
        {floors.map((floor: any) => {
          const units = apartments.filter((a: any) => String(a.floorId) === String(floor._id));
          return (
            <AppCard
              key={String(floor._id)}
              icon={Layers}
              title={<span className="text-base font-semibold">Floor: {floor.label}</span>}
              action={
                <div className="flex items-center gap-2">
                  <Badge>{units.length}{floor.apartmentCapacity ? ` / ${floor.apartmentCapacity}` : ""} units</Badge>
                  <FloorRowActions floor={{ id: String(floor._id), buildingId: id, label: floor.label, order: floor.order ?? 0, capacity: floor.apartmentCapacity ?? 0 }} />
                  <AddApartmentDialog
                    buildingId={id}
                    floorId={String(floor._id)}
                    floorLabel={floor.label}
                    chargeTypes={chargeTypes}
                    trigger={<><Plus className="mr-1.5 h-3.5 w-3.5" /> Add apartment</>}
                  />
                </div>
              }
            >
              {units.length === 0 ? <p className="text-sm text-ink-muted">No apartments on this floor.</p> : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {units.map((a: any) => (
                    <ClickableCard key={String(a._id)} href={`/admin/apartments/${String(a._id)}`} className={cn("rounded-xl border p-3 transition hover:shadow-sm", a.status === "OCCUPIED" ? "border-red-200 bg-red-50" : a.status === "MAINTENANCE" ? "border-amber-200 bg-amber-50" : "border-green-200 bg-green-50")}>
                      <div className="flex items-center justify-between gap-2">
                        <Link href={`/admin/apartments/${String(a._id)}`} className="font-mono text-sm font-semibold hover:underline">{a.unitCode}</Link>
                        <Badge tone={tone(a.status) as any}>{a.status === "MAINTENANCE" ? "INACTIVE" : a.status}</Badge>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">{apartmentRoomSummary(a)}</p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-slate-700">{formatMoney(a.defaultRent || 0)}</span>
                        <ApartmentTileActions apartmentId={String(a._id)} unitCode={a.unitCode} status={a.status} />
                      </div>
                    </ClickableCard>
                  ))}
                </div>
              )}
            </AppCard>
          );
        })}
      </div>
    </>
  );
}
