export const dynamic = "force-dynamic";
import { PageTitle, EmptyState, Badge } from "@/components/ui/primitives";
import { AppCard } from "@/components/ui/app-card";
import { connectDB } from "@/lib/db";
import { AuditLogModel } from "@/modules/audit/model";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoney } from "@/lib/money";
import { redirect } from "next/navigation";
import { ScrollText, TrendingDown, TrendingUp } from "lucide-react";


export default async function AuditLogPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await connectDB();
  const filter = user.role === "SUPER_ADMIN" ? {} : { $or: [{ ownerId: user.sub }, { actorId: user.sub }] };
  const rentChange = { entityType: "Apartment", action: "apartment.rent_update" };
  const [logs, rentLogs] = await Promise.all([
    AuditLogModel.find({ ...filter, $nor: [rentChange] }).sort({ createdAt: -1 }).limit(200).lean(),
    AuditLogModel.find({ ...filter, ...rentChange }).sort({ createdAt: -1 }).limit(100).lean(),
  ]);
  return (
    <>
      <PageTitle title="Audit log" subtitle="Recent state-changing actions" />

      <div className="space-y-5">
        <AppCard title="Apartment configuration history" icon={ScrollText} action={<span className="text-xs text-ink-muted">{rentLogs.length} entries</span>}>
          {rentLogs.length === 0 ? (
            <EmptyState title="No rent changes yet" description="Rent increases and reductions on apartments will appear here." />
          ) : (
            <div className="divide-y divide-card-border/70">
              {rentLogs.map((entry: any) => {
                const before = Number(entry.before?.defaultRent ?? 0);
                const after = Number(entry.after?.defaultRent ?? 0);
                const increased = after > before;
                return (
                  <div key={String(entry._id)} className="flex items-center justify-between gap-3 px-1 py-3 text-sm first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium">Unit {entry.after?.unitCode || entry.before?.unitCode || entry.entityId}</p>
                      <p className="text-xs text-ink-muted">{new Date(entry.createdAt).toLocaleString()} · actor {entry.actorId ? String(entry.actorId) : "system"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-right">
                      <span className="tabular-nums text-ink-muted">{formatMoney(before)}</span>
                      <span aria-hidden>→</span>
                      <span className="font-medium tabular-nums">{formatMoney(after)}</span>
                      <Badge tone={increased ? "red" : "green"}>
                        {increased ? <TrendingUp className="mr-1 h-3 w-3" /> : <TrendingDown className="mr-1 h-3 w-3" />}
                        {increased ? "Increased" : "Reduced"}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AppCard>

        {logs.length === 0 ? <EmptyState title="No audit entries yet" /> : (
          <AppCard title="Recent activity" icon={ScrollText} action={<span className="text-xs text-ink-muted">{logs.length} entries</span>}>
            <div className="divide-y divide-card-border/70">
              {logs.map((l: any) => (
                <div key={String(l._id)} className="px-1 py-3 text-sm first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium">{l.action}</span>
                    <span className="text-xs text-ink-muted">{new Date(l.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-xs text-ink-muted">{l.entityType} · {l.entityId ? String(l.entityId) : "—"} · actor {l.actorId ? String(l.actorId) : "system"}</p>
                </div>
              ))}
            </div>
          </AppCard>
        )}
      </div>
    </>
  );
}
