export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser, getTenantProfile } from "@/modules/tenancies/repository";
import { connectDB } from "@/lib/db";
import { ApartmentModel } from "@/modules/properties/model";
import { getBuilding, listFloors } from "@/modules/properties/repository";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/money";
import { ChangePasswordForm } from "@/modules/auth/components/change-password-form";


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
        </CardContent>
      </Card>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-xs uppercase text-slate-500">{label}</p><p className="mt-0.5 font-medium">{value}</p></div>;
}
