export const dynamic = "force-dynamic";

import Link from "next/link";
import { PageTitle, EmptyState, Input, Select, Button } from "@/components/ui/primitives";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { AppCard } from "@/components/ui/app-card";
import { cancelSmsAction, resendSmsAction } from "@/modules/sms/actions";
import { SmsStatusBadge } from "@/modules/sms/components/sms-status-badge";
import { SMS_STATUSES } from "@/modules/sms/model";
import { maskPhone, normalizePhone } from "@/modules/sms/phone";
import { listSmsLogs } from "@/modules/sms/repository";
import { smsLogFilterSchema } from "@/modules/sms/schema";
import { getSmsHealthWarning } from "@/modules/sms/service";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel } from "@/modules/properties/model";
import { getCurrentUser } from "@/lib/current-user";
import { redirect } from "next/navigation";
import { Filter, MessageSquare } from "lucide-react";

const RELATED_TYPES = ["PAYMENT", "TEST", "NOTIFICATION", "ANNOUNCEMENT", "SMS"];

type SmsLogRow = {
  _id: unknown;
  to: string;
  body: string;
  status: string;
  attempts?: number;
  gatewayMessageId?: string;
  lastError?: string;
  relatedType?: string;
  relatedId?: string;
  tenancyId?: unknown;
  sentAt?: Date | string;
  deliveredAt?: Date | string;
  nextAttemptAt?: Date | string;
  createdAt: Date | string;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildQuery(filters: { status?: string; relatedType?: string; phone?: string; from?: string; to?: string }) {
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  if (filters.relatedType) query.relatedType = filters.relatedType;
  if (filters.phone) {
    const normalized = normalizePhone(filters.phone);
    if (normalized) {
      query.to = normalized;
    } else {
      const digits = filters.phone.replace(/\D/g, "");
      if (digits) query.to = { $regex: `${escapeRegex(digits.slice(-4))}$` };
    }
  }
  const createdAt: Record<string, Date> = {};
  if (filters.from) {
    const from = new Date(filters.from);
    if (!Number.isNaN(from.getTime())) createdAt.$gte = from;
  }
  if (filters.to) {
    const to = new Date(filters.to);
    if (!Number.isNaN(to.getTime())) {
      to.setHours(23, 59, 59, 999);
      createdAt.$lte = to;
    }
  }
  if (Object.keys(createdAt).length) query.createdAt = createdAt;
  return query;
}

export default async function SmsLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user || user.role !== "SUPER_ADMIN") redirect("/admin/dashboard");
  const raw = await searchParams;
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) flat[key] = Array.isArray(value) ? value[0] ?? "" : value ?? "";
  const parsed = smsLogFilterSchema.safeParse(flat);
  const filters = parsed.success ? parsed.data : {};
  const [logsRaw, warning] = await Promise.all([listSmsLogs(buildQuery(filters), 100), getSmsHealthWarning()]);
  const logs = logsRaw as unknown as SmsLogRow[];
  const hasFilters = Boolean(filters.status || filters.relatedType || filters.phone || filters.from || filters.to);

  // Join each log to its tenancy so the row can show tenant + unit (phone stays masked).
  const tenancyIds = [...new Set(logs.map((log) => log.tenancyId).filter(Boolean).map(String))];
  const tenancies = tenancyIds.length ? await TenancyModel.find({ _id: { $in: tenancyIds } }).lean() : [];
  const [smsProfiles, smsApartments] = await Promise.all([
    TenantProfileModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.tenantProfileId) } }).select("fullName").lean(),
    ApartmentModel.find({ _id: { $in: tenancies.map((tenancy: any) => tenancy.apartmentId) } }).select("unitCode").lean(),
  ]);
  const smsTenancyById = new Map(tenancies.map((tenancy: any) => [String(tenancy._id), tenancy]));
  const smsProfileById = new Map(smsProfiles.map((profile: any) => [String(profile._id), profile.fullName]));
  const smsUnitById = new Map(smsApartments.map((apartment: any) => [String(apartment._id), apartment.unitCode]));
  const contextOf = (log: SmsLogRow) => {
    const tenancy: any = log.tenancyId ? smsTenancyById.get(String(log.tenancyId)) : null;
    if (!tenancy) return null;
    return { tenant: smsProfileById.get(String(tenancy.tenantProfileId)) || "", unit: smsUnitById.get(String(tenancy.apartmentId)) || "" };
  };

  return (
    <>
      <PageTitle title="SMS log" subtitle="Payment SMS delivery, retries and gateway status" />

      {warning && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">⚠ {warning}</p>
      )}

      <AppCard title="Filters" icon={Filter} className="mb-5">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <div>
            <label htmlFor="status" className="mb-1 block text-xs font-medium text-ink-muted">Status</label>
            <AutoSubmitSelect id="status" name="status" defaultValue={filters.status || ""}>
              <option value="">All statuses</option>
              {SMS_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
            </AutoSubmitSelect>
          </div>
          <div>
            <label htmlFor="relatedType" className="mb-1 block text-xs font-medium text-ink-muted">Type</label>
            <AutoSubmitSelect id="relatedType" name="relatedType" defaultValue={filters.relatedType || ""}>
              <option value="">All types</option>
              {RELATED_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </AutoSubmitSelect>
          </div>
          <div>
            <label htmlFor="phone" className="mb-1 block text-xs font-medium text-ink-muted">Phone</label>
            <Input id="phone" name="phone" placeholder="017… or +880…" defaultValue={filters.phone || ""} />
          </div>
          <div>
            <label htmlFor="from" className="mb-1 block text-xs font-medium text-ink-muted">From</label>
            <Input id="from" name="from" type="date" defaultValue={filters.from || ""} />
          </div>
          <div>
            <label htmlFor="to" className="mb-1 block text-xs font-medium text-ink-muted">To</label>
            <Input id="to" name="to" type="date" defaultValue={filters.to || ""} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" className="flex-1">Filter</Button>
            {hasFilters && <Link href="/admin/sms" className="flex min-h-11 items-center justify-center rounded-xl border border-card-border bg-white px-3 text-sm">Reset</Link>}
          </div>
        </form>
      </AppCard>

      <p className="mb-3 text-xs text-slate-500">Showing {logs.length} most recent log(s). Phone numbers are masked.</p>

      {logs.length === 0 ? (
        <EmptyState title="No SMS logs" description="Payment SMS rows will appear here once a payment is confirmed." />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {logs.map((log) => {
            const id = String(log._id);
            const context = contextOf(log);
            return (
              <AppCard key={id} icon={MessageSquare} title={maskPhone(log.to)} action={<SmsStatusBadge status={log.status} />}>
                <div className="space-y-2">
                  <p className="truncate text-xs text-ink-muted">
                    {context ? `${context.tenant || "Tenant"} · Unit ${context.unit || "—"} · ` : ""}
                    {log.relatedType || "GENERAL"}
                    {log.relatedId ? ` · ${log.relatedId.slice(-8)}` : ""} · {new Date(log.createdAt).toLocaleString()}
                  </p>

                  <p className="break-words text-sm text-slate-700">{log.body}</p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span>Attempts: {log.attempts ?? 0}</span>
                    {log.gatewayMessageId && <span className="truncate">Gateway: {log.gatewayMessageId}</span>}
                    {log.sentAt && <span>Sent: {new Date(log.sentAt).toLocaleString()}</span>}
                    {log.deliveredAt && <span>Delivered: {new Date(log.deliveredAt).toLocaleString()}</span>}
                    {log.nextAttemptAt && <span>Next retry: {new Date(log.nextAttemptAt).toLocaleString()}</span>}
                  </div>

                  {log.lastError && (
                    <p className="rounded bg-red-50 px-2 py-1 text-xs text-red-700">Last error: {log.lastError}</p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {log.status === "FAILED" && (
                      <form action={resendSmsAction}>
                        <input type="hidden" name="smsId" value={id} />
                        <Button type="submit" variant="secondary" className="min-h-9 px-3 py-1.5 text-xs">Resend</Button>
                      </form>
                    )}
                    {["QUEUED", "FAILED"].includes(log.status) && (
                      <form action={cancelSmsAction}>
                        <input type="hidden" name="smsId" value={id} />
                        <Button type="submit" variant="ghost" className="min-h-9 px-3 py-1.5 text-xs text-red-700">Cancel</Button>
                      </form>
                    )}
                  </div>
                </div>
              </AppCard>
            );
          })}
        </div>
      )}
    </>
  );
}
