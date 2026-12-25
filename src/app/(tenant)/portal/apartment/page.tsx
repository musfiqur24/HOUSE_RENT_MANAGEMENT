export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser, getTenantProfile } from "@/modules/tenancies/repository";
import { connectDB } from "@/lib/db";
import { ApartmentModel } from "@/modules/properties/model";
import { getBuilding, listFloors } from "@/modules/properties/repository";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { ChangePasswordForm } from "@/modules/auth/components/change-password-form";
import { chargesForPeriod } from "@/modules/billing/service";
import { getManagerContactForTenancy } from "@/modules/tenancies/service";
import { monthKey } from "@/lib/utils";


export default async function ApartmentPage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const tenancy = await getActiveTenancyForUser(user.sub);
  if (!tenancy) return null;
  await connectDB();
  const apartment = await ApartmentModel.findById((tenancy as any).apartmentId).lean();
  const building = apartment ? await getBuilding(String((apartment as any).buildingId)) : null;
  const floors = building ? await listFloors(String(building._id)) : [];
  const floor = floors.find((f: any) => String(f._id) === String((apartment as any).floorId));
  const manager = await getManagerContactForTenancy(tenancy as any);
  const charges = chargesForPeriod(tenancy, monthKey(new Date()));
  return (
    <>
      <PageTitle title="My apartment & lease" />
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-2">
          <Info label="Unit" value={(apartment as any)?.unitCode || "—"} />
          <Info label="Building" value={building?.name || "—"} />
          <Info label="Floor" value={floor?.label || "—"} />
          <Info label="Lease start" value={new Date((tenancy as any).startDate).toLocaleDateString()} />
          <Info label="Monthly rent" value={formatMoney((tenancy as any).monthlyRent)} />
          <Info label="Deposit" value={formatMoney((tenancy as any).deposit || 0)} />
          <Info label="Billing / Due day" value={`${(tenancy as any).billingDay} / ${(tenancy as any).dueDay}`} />
          <Info label="Lease end" value={(tenancy as any).leaseEndDate ? new Date((tenancy as any).leaseEndDate).toLocaleDateString() : "—"} />
          <Info
            label="Manager"
            value={
              manager ? (
                <>
                  {manager.name || "—"}
                  {manager.phone && (
                    <>
                      <br />
                      <a className="text-brand-700 hover:underline" href={`tel:${manager.phone}`}>{manager.phone}</a>
                    </>
                  )}
                  {manager.email && (
                    <>
                      <br />
                      <a className="text-brand-700 hover:underline" href={`mailto:${manager.email}`}>{manager.email}</a>
                    </>
                  )}
                </>
              ) : (
                "—"
              )
            }
          />
          <div className="border-t border-slate-100 pt-3 sm:col-span-2">
            <p className="text-xs uppercase text-slate-500">Recurring charges</p>
            {charges.length === 0 ? (
              <p className="mt-1 text-sm text-slate-500">—</p>
            ) : (
              charges.map((charge: any) => (
                <div key={charge.name} className="mt-1 flex items-center justify-between text-sm">
                  <span>{charge.name}</span>
                  <span className="font-medium tabular-nums">{formatMoney(charge.amount || 0)}</span>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-xs uppercase text-slate-500">{label}</p><p className="mt-0.5 font-medium">{value}</p></div>;
}
