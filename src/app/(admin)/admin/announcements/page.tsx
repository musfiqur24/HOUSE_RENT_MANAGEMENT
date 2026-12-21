export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, CardHeader, EmptyState } from "@/components/ui/primitives";
import { connectDB } from "@/lib/db";
import { AnnouncementModel } from "@/modules/notifications/model";
import { CreateAnnouncementForm } from "@/modules/notifications/components/create-announcement-form";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { redirect } from "next/navigation";


export default async function AdminAnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const list = await AnnouncementModel.find(ownerFilter(user)).sort({ createdAt: -1 }).lean();
  return (
    <>
      <PageTitle title="Announcements" subtitle="Post notices to tenants" />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div>
          {list.length === 0 ? <EmptyState title="No announcements yet" /> : (
            <div className="space-y-3">
              {list.map((a: any) => (
                <Card key={String(a._id)}><CardContent className="p-4">
                  <div className="flex items-start justify-between"><h2 className="font-semibold">{a.title}</h2><span className="text-xs text-slate-500">{new Date(a.publishAt).toLocaleString()}</span></div>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{a.body}</p>
                  <p className="mt-2 text-xs text-slate-500">Target: {a.target.type}{a.target.ids?.length ? ` (${a.target.ids.length})` : ""}</p>
                </CardContent></Card>
              ))}
            </div>
          )}
        </div>
        <Card><CardHeader><h2 className="font-semibold">New announcement</h2></CardHeader><CardContent><CreateAnnouncementForm /></CardContent></Card>
      </div>
    </>
  );
}
