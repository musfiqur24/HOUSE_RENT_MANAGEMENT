export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { connectDB } from "@/lib/db";
import { NotificationModel } from "@/modules/notifications/model";
import { PageTitle, Card, CardContent, Badge } from "@/components/ui/primitives";
import { markNotificationReadAction, markAllReadAction } from "@/modules/notifications/actions";


export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  await connectDB();
  const notes = await NotificationModel.find({ userId: user.sub }).sort({ createdAt: -1 }).limit(100).lean();
  return (
    <>
      <PageTitle title="Notifications" subtitle="Your recent activity" action={
        <form action={markAllReadAction}><button className="text-sm text-brand-700">Mark all read</button></form>
      } />
      <div className="space-y-3">
        {notes.length === 0 ? <Card><CardContent className="p-5 text-sm text-slate-600">No notifications yet.</CardContent></Card> : notes.map((n: any) => (
          <Card key={String(n._id)} className={n.isRead ? "" : "border-brand-300"}>
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div>
                <p className="font-medium">{n.title}</p>
                <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                <p className="mt-1 text-xs text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>
              </div>
              {!n.isRead && <form action={markNotificationReadAction}><input type="hidden" name="id" value={String(n._id)} /><button className="text-sm text-brand-700">Mark read</button></form>}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
