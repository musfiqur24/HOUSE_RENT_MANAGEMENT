export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getTenantProfile } from "@/modules/tenancies/repository";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { ChangePasswordForm } from "@/modules/auth/components/change-password-form";


export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const profile = user.tenantProfileId ? await getTenantProfile(user.tenantProfileId) : null;
  return (
    <>
      <PageTitle title="My profile" subtitle="Your contact information and password" />
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-3 p-5 text-sm">
            <Info label="Full name" value={profile?.fullName || user.name} />
            <Info label="Phone" value={user.phone} />
            <Info label="Email" value={profile?.email || "—"} />
            <Info label="Permanent address" value={profile?.address || "—"} />
            <Info label="Emergency contact" value={profile?.emergencyContact?.name ? `${profile.emergencyContact.name} (${profile.emergencyContact.phone})` : "—"} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5"><ChangePasswordForm /></CardContent>
        </Card>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div><p className="text-xs uppercase text-slate-500">{label}</p><p className="mt-0.5 font-medium">{value}</p></div>;
}
