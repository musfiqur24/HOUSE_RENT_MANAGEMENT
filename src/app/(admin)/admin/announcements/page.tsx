export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, EmptyState } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { connectDB } from "@/lib/db";
import { AnnouncementModel } from "@/modules/notifications/model";
import { CreateAnnouncementForm } from "@/modules/notifications/components/create-announcement-form";
import { getCurrentUser } from "@/lib/current-user";
import { ownerFilter } from "@/lib/access";
import { redirect } from "next/navigation";
import { Megaphone } from "lucide-react";


export default async function AdminAnnouncementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const list = await AnnouncementModel.find(ownerFilter(user)).sort({ createdAt: -1 }).lean();
  return (
    <>
      <PageTitle
        title="Announcements"
        subtitle="Post notices to tenants"
        action={
          <Modal
            title="New announcement"
            description="Publish a notice to your tenants, optionally by SMS."
            size="lg"
            trigger={<><Megaphone className="mr-2 h-4 w-4" /> New announcement</>}
          >
            <CreateAnnouncementForm />
          </Modal>
        }
      />
      {list.length === 0 ? <EmptyState title="No announcements yet" /> : (
        <div className="grid gap-3 xl:grid-cols-2">
          {list.map((a: any) => (
            <Card key={String(a._id)}><CardContent className="p-4">
              <div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{a.title}</h2><span className="shrink-0 text-xs text-slate-500">{new Date(a.publishAt).toLocaleString()}</span></div>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{a.body}</p>
              <p className="mt-2 text-xs text-slate-500">Target: {a.target.type}{a.target.ids?.length ? ` (${a.target.ids.length})` : ""}</p>
            </CardContent></Card>
          ))}
        </div>
      )}
    </>
  );
}
