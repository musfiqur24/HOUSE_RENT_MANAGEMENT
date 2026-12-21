export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser, getTenantProfile } from "@/modules/tenancies/repository";
import { listAnnouncementsForTenant } from "@/modules/notifications/service";
import { PageTitle, Card, CardContent, EmptyState } from "@/components/ui/primitives";


export default async function TenantAnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const tenancy = await getActiveTenancyForUser(user.sub);
  if (!tenancy) return null;
  const list = await listAnnouncementsForTenant({ apartmentId: String((tenancy as any).apartmentId), startDate: new Date((tenancy as any).startDate), ownerId: (tenancy as any).ownerId ? String((tenancy as any).ownerId) : undefined });
  return (
    <>
      <PageTitle title="Announcements" subtitle="Notices for your apartment" />
      {list.length === 0 ? <EmptyState title="No announcements" description="Nothing posted for your unit yet." /> : (
        <div className="space-y-4">
          {list.map((a: any) => (
            <Card key={String(a._id)}>
              <CardContent className="p-5">
                <h2 className="font-semibold">{a.title}</h2>
                <p className="mt-1 text-xs text-slate-500">{new Date(a.publishAt).toLocaleString()}</p>
                <div className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{a.body}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
