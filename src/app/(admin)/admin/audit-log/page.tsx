export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, EmptyState } from "@/components/ui/primitives";
import { connectDB } from "@/lib/db";
import { AuditLogModel } from "@/modules/audit/model";
import { getCurrentUser } from "@/lib/current-user";
import { redirect } from "next/navigation";


export default async function AuditLogPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const filter = user.role === "SUPER_ADMIN" ? {} : { $or: [{ ownerId: user.sub }, { actorId: user.sub }] };
  const logs = await AuditLogModel.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  return (
    <>
      <PageTitle title="Audit log" subtitle="Recent state-changing actions" />
      {logs.length === 0 ? <EmptyState title="No audit entries yet" /> : (
        <Card><CardContent className="divide-y divide-slate-100 p-0">
          {logs.map((l: any) => (
            <div key={String(l._id)} className="px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{l.action}</span>
                <span className="text-xs text-slate-500">{new Date(l.createdAt).toLocaleString()}</span>
              </div>
              <p className="text-xs text-slate-500">{l.entityType} · {l.entityId ? String(l.entityId) : "—"} · actor {l.actorId ? String(l.actorId) : "system"}</p>
            </div>
          ))}
        </CardContent></Card>
      )}
    </>
  );
}
