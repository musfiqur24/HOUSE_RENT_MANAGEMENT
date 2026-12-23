export const dynamic = "force-dynamic";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { listApartments, listBuildings, listFloors } from "@/modules/properties/repository";
import { PageTitle, Card, CardContent, CardHeader, Badge, EmptyState } from "@/components/ui/primitives";
import { ApartmentFilters } from "@/modules/properties/components/apartment-filters";
import { apartmentRoomSummary } from "@/modules/properties/labels";
import { formatMoney } from "@/lib/money";

const TONE = { OCCUPIED: "green", MAINTENANCE: "amber", VACANT: "slate" } as const;

export default async function ApartmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ buildingId?: string; q?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const buildings = await listBuildings(user);
  const buildingId = query.buildingId && buildings.some((building: any) => String(building._id) === query.buildingId)
    ? query.buildingId
    : undefined;
  const [apartments, floorsByBuilding] = await Promise.all([
    listApartments({ buildingId }, user),
    Promise.all(buildings.map((building: any) => listFloors(String(building._id), user))),
  ]);
  const buildingName = new Map(buildings.map((building: any) => [String(building._id), building.name]));
  const floorLabel = new Map<string, string>();
  floorsByBuilding.flat().forEach((floor: any) => floorLabel.set(String(floor._id), floor.label));

  const needle = (query.q || "").trim().toLowerCase();
  const rows = needle
    ? apartments.filter((apartment: any) => `${apartment.unitCode} ${buildingName.get(String(apartment.buildingId)) || ""}`.toLowerCase().includes(needle))
    : apartments;

  return (
    <>
      <PageTitle title="Apartments" subtitle="Every unit, with its tenant history and ledger" />

      <div className="mb-5 rounded-2xl border border-line bg-surface p-3">
        <ApartmentFilters
          buildings={buildings.map((building: any) => ({ id: String(building._id), name: building.name }))}
          buildingId={buildingId}
          q={query.q || ""}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No apartments found" description="Create apartments from a property's floor page." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((apartment: any) => (
            <Link key={String(apartment._id)} href={`/admin/apartments/${String(apartment._id)}`} className="block">
              <Card className="h-full transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg">
                <CardHeader className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-slate-900">Unit {apartment.unitCode}</h2>
                    <p className="mt-1 truncate text-sm text-slate-500">
                      {buildingName.get(String(apartment.buildingId)) || "Unknown building"}
                      {floorLabel.get(String(apartment.floorId)) ? ` · ${floorLabel.get(String(apartment.floorId))}` : ""}
                    </p>
                  </div>
                  <Badge tone={TONE[apartment.status as keyof typeof TONE] || "slate"}>{apartment.status}</Badge>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                  <span>{apartmentRoomSummary(apartment)}</span>
                  <span className="font-medium text-slate-800">{formatMoney(apartment.defaultRent || 0)}</span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
