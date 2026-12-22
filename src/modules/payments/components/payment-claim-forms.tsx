"use client";

import { useActionState, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Input, Label } from "@/components/ui/primitives";
import { approveClaimAction, regenerateInvoiceLinkAction, rejectClaimAction, reversePaymentAction, revokeInvoiceLinkAction } from "../actions";

type InvoiceOption = { id: string; period: string; dueDate?: string; balance: number };

/** Approve a claim with FIFO defaults; every amount is editable (admin override). */
export function ApproveClaimForm({ paymentId, amountMinor, invoices }: { paymentId: string; amountMinor: number; invoices: InvoiceOption[] }) {
  const t = useTranslations("payments.detail");
  const common = useTranslations("common");
  const [state, action, pending] = useActionState(approveClaimAction, null as any);

  const planned = useMemo(() => {
    return invoices
      .reduce<{ rows: Array<(typeof invoices)[number] & { applied: number }>; remaining: number }>(
        (acc, invoice) => {
          const applied = Math.max(0, Math.min(acc.remaining, invoice.balance));
          return { rows: [...acc.rows, { ...invoice, applied }], remaining: acc.remaining - applied };
        },
        { rows: [], remaining: amountMinor }
      )
      .rows;
  }, [amountMinor, invoices]);

  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(planned.map((invoice) => [invoice.id, (invoice.applied / 100).toFixed(2)]))
  );
  const allocated = Object.values(values).reduce((sum, value) => sum + Math.round((Number(value) || 0) * 100), 0);
  const credit = amountMinor - allocated;
  const overAllocated = allocated > amountMinor;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="paymentId" value={paymentId} />
      <div>
        <p className="text-sm font-medium">{t("approveTitle")}</p>
        <p className="text-xs text-slate-500">{t("approveHint")}</p>
      </div>
      {invoices.length === 0 ? (
        <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">{t("noAllocations")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">{t("invoice")}</th>
                <th className="px-3 py-2 text-right">{t("invoiceBalance")}</th>
                <th className="px-3 py-2 text-right">{t("allocate")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {planned.map((invoice) => (
                <tr key={invoice.id}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{invoice.period}</p>
                    {invoice.dueDate && <p className="text-xs text-slate-500">{t("due")}: {new Date(invoice.dueDate).toLocaleDateString()}</p>}
                    <input type="hidden" name="invoiceId" value={invoice.id} />
                  </td>
                  <td className="px-3 py-2 text-right text-slate-600">{(invoice.balance / 100).toFixed(2)}</td>
                  <td className="px-3 py-2 text-right">
                    <Input
                      aria-label={`${t("allocate")} ${invoice.period}`}
                      name="allocation"
                      type="number"
                      min="0"
                      step="0.01"
                      value={values[invoice.id] ?? ""}
                      onChange={(event) => setValues((previous) => ({ ...previous, [invoice.id]: event.target.value }))}
                      className="ml-auto max-w-32 text-right"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={`text-xs ${overAllocated ? "text-red-600" : "text-slate-500"}`}>
        {t("remainingAfter")}: {Math.max(0, credit / 100).toFixed(2)}
      </p>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" disabled={pending || overAllocated}>
        {pending ? common("loading") : t("approve")}
      </Button>
    </form>
  );
}

export function RejectClaimForm({ paymentId }: { paymentId: string }) {
  const t = useTranslations("payments.detail");
  const common = useTranslations("common");
  const [state, action, pending] = useActionState(rejectClaimAction, null as any);
  return (
    <form action={action} className="space-y-2 rounded-xl border border-red-100 bg-red-50/50 p-3">
      <input type="hidden" name="paymentId" value={paymentId} />
      <Label htmlFor="reject-reason">{t("rejectReason")}</Label>
      <Input id="reject-reason" name="reason" placeholder="…" />
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" variant="danger" disabled={pending}>{pending ? common("loading") : t("reject")}</Button>
    </form>
  );
}

export function ReversePaymentForm({ paymentId }: { paymentId: string }) {
  const t = useTranslations("payments.detail");
  const common = useTranslations("common");
  const [state, action, pending] = useActionState(reversePaymentAction, null as any);
  return (
    <form action={action} className="space-y-2 rounded-xl border border-red-100 bg-red-50/50 p-3">
      <input type="hidden" name="paymentId" value={paymentId} />
      <p className="text-sm font-medium text-red-800">{t("reverse")}</p>
      <p className="text-xs text-red-700">{t("reverseHint")}</p>
      <Label htmlFor="reverse-reason">{t("reverseReason")}</Label>
      <Input id="reverse-reason" name="reason" required />
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" variant="danger" disabled={pending}>{pending ? common("loading") : t("reverse")}</Button>
    </form>
  );
}

export type LinkRow = { id: string; expiresAt: string; revokedAt?: string; viewCount: number; lastViewedAt?: string };

export function InvoiceLinkPanel({ paymentId, links }: { paymentId: string; links: LinkRow[] }) {
  const t = useTranslations("payments.links");
  const common = useTranslations("common");
  const [generated, generateAction, generating] = useActionState(regenerateInvoiceLinkAction, null as any);
  const [revoked, revokeAction, revoking] = useActionState(revokeInvoiceLinkAction, null as any);

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">{t("title")}</p>
        <p className="text-xs text-slate-500">{t("hint")}</p>
      </div>

      {links.length === 0 ? <p className="text-xs text-slate-500">{t("noLinks")}</p> : (
        <ul className="space-y-2">
          {links.map((link) => {
            const active = !link.revokedAt && new Date(link.expiresAt) > new Date();
            return (
              <li key={link.id} className="flex flex-col gap-1 rounded-xl border border-slate-200 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className={active ? "font-medium text-emerald-700" : "font-medium text-slate-500"}>{active ? t("active") : t("revoked")}</p>
                  <p className="text-slate-500">{t("expires", { date: new Date(link.expiresAt).toLocaleDateString() })} · {t("views", { count: link.viewCount })}</p>
                  {link.lastViewedAt && <p className="text-slate-400">{t("lastViewed", { date: new Date(link.lastViewedAt).toLocaleString() })}</p>}
                </div>
                {active && (
                  <form action={revokeAction}>
                    <input type="hidden" name="paymentId" value={paymentId} />
                    <input type="hidden" name="linkId" value={link.id} />
                    <button type="submit" disabled={revoking} className="rounded-lg border border-red-200 px-2.5 py-1.5 font-medium text-red-700 hover:bg-red-50">
                      {t("revoke")}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {revoked?.ok && <p className="text-xs text-green-700">{revoked.message}</p>}

      <form action={generateAction}>
        <input type="hidden" name="paymentId" value={paymentId} />
        <button type="submit" disabled={generating} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
          {generating ? common("loading") : links.length ? t("regenerate") : t("generate")}
        </button>
      </form>

      {generated?.ok && generated.data?.url && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
          <p className="font-medium text-amber-900">{t("once")}</p>
          <CopyField value={generated.data.url} label={t("copyLabel")} copyLabel={common("copy")} />
        </div>
      )}
      {generated && !generated.ok && <p className="text-xs text-red-600">{generated.error}</p>}
    </div>
  );
}

function CopyField({ value, label, copyLabel }: { value: string; label: string; copyLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <label className="mt-2 block">
      <span className="mb-1 block text-[11px] font-medium text-amber-900">{label}</span>
      <span className="flex gap-2">
        <input readOnly value={value} className="min-w-0 flex-1 rounded-lg border border-amber-200 bg-white px-2 py-1.5 font-mono text-[11px]" onFocus={(event) => event.target.select()} />
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
          className="rounded-lg bg-amber-900 px-2.5 py-1.5 font-medium text-white"
        >
          {copied ? "✓" : copyLabel}
        </button>
      </span>
    </label>
  );
}
