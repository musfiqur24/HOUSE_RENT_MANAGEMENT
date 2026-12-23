export const dynamic = "force-dynamic";
import { Badge, EmptyState, PageTitle } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { ViewToggle, resolveView } from "@/components/ui/view-toggle";
import { ClickableCard, ClickableRow } from "@/components/ui/clickable-row";
import { BuildingRowActions } from "@/modules/properties/components/building-row-actions";
import { listBuildings } from "@/modules/properties/repository";
import Link from "next/link";
import { CreateBuildingDialog } from "@/modules/properties/components/create-building-dialog";
import { getCurrentUser } from "@/lib/current-user";
import { listAdmins } from "@/modules/admins/service";
import { redirect } from "next/navigation";
import { Building2, Plus, Warehouse } from "lucide-react";
import { cn } from "@/lib/utils";


export default async function PropertiesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const query = await searchParams;
  const view = resolveView(query.view);
  const buildings = await listBuildings(user);
  const admins = user.role === "SUPER_ADMIN" ? await listAdmins() : [];
  const adminMap = new Map<string, string>(admins.map((a) => [String(a._id), a.name]));

  return (
    <>
      <PageTitle
        title="Properties"
        subtitle="Buildings, floors and apartments"
        action={
          <div className="flex items-center gap-2">
            <ViewToggle view={view} basePath="/admin/properties" params={{}} />
            <CreateBuildingDialog
              admins={user.role === "SUPER_ADMIN" ? admins.map((a) => ({ id: String(a._id), name: a.name, phone: a.phone })) : undefined}
              trigger={<><Plus className="mr-2 h-4 w-4" /> Add building</>}
            />
          </div>
        }
      />

      {buildings.length === 0 ? (
        <EmptyState title="No buildings yet" description="Use “Add building” to create your first property." />
      ) : (
        <>
          {view === "table" && (
            <div className="hidden md:block">
              <AppCard title="All buildings" icon={Warehouse} action={<span className="text-xs text-slate-500">{buildings.length} buildings</span>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-ink-muted">
                <tr className="border-b border-card-border">
                  <th className="py-2 pr-3 font-medium">Building</th>
                  <th className="px-3 py-2 font-medium">Address</th>
                  <th className="px-3 py-2 font-medium">Admin</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="py-2 pl-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border/70">
                {(buildings as any[]).map((building) => (
                  <ClickableRow key={String(building._id)} href={`/admin/properties/${String(building._id)}`}>
                    <td className="max-w-48 truncate py-2 pr-3 font-medium">
                      <Link href={`/admin/properties/${String(building._id)}`} className="hover:underline">{building.name}</Link>
                    </td>
                    <td className="px-3 py-2 text-xs text-ink-muted">{building.address || "No address"}</td>
                    <td className="px-3 py-2 text-xs">{adminMap.get(String(building.ownerId)) || "—"}</td>
                    <td className="px-3 py-2"><Badge tone="green">Active</Badge></td>
                    <td className="py-2 pl-3">
                      <BuildingRowActions building={{ id: String(building._id), name: building.name, address: building.address, notes: building.notes }} />
                    </td>
                  </ClickableRow>
                ))}
              </tbody>
            </table>
          </div>
              </AppCard>
            </div>
          )}
          <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3", view === "table" && "md:hidden")}>
          {(buildings as any[]).map((building, index) => (
            <ClickableCard key={String(building._id)} href={`/admin/properties/${String(building._id)}`} className="h-full min-w-0">
            <AppCard
              key={String(building._id)}
              icon={Building2}
              tone={(["green", "teal", "amber", "violet", "blue", "rose"] as const)[index % 6]}
              title={<Link href={`/admin/properties/${String(building._id)}`} className="hover:underline">{building.name}</Link>}
              action={<Badge tone="green">Active</Badge>}
              footer={<BuildingRowActions building={{ id: String(building._id), name: building.name, address: building.address, notes: building.notes }} />}
              className="h-full"
            >
              <p className="text-sm text-ink-muted">{building.address || "No address"}</p>
              {adminMap.get(String(building.ownerId)) && (
                <div className="mt-2"><Badge tone="blue">Admin: {adminMap.get(String(building.ownerId))}</Badge></div>
              )}
            </AppCard>
            </ClickableCard>
          ))}
          </div>
        </>
      )}
    </>
  );
}
