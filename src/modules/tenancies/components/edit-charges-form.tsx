"use client";
import { useActionState, useState } from "react";
import { useLocale } from "next-intl";
import { updateChargesAction } from "@/modules/tenancies/actions";
import { Button, Input, Label } from "@/components/ui/primitives";
import { formatMoneyLocalized } from "@/lib/format";

type ChargeOption = { key: string; name: string; kind: "FIXED" | "VARIABLE"; defaultAmount: number };
type CurrentCharge = { key?: string; name: string; amount: number; type: string };

/** Schedules a charge change for an existing tenancy; the month decides when it applies. */
export function EditChargesForm({ tenancyId, chargeTypes, currentCharges }: { tenancyId: string; chargeTypes: ChargeOption[]; currentCharges: CurrentCharge[] }) {
  const locale = useLocale();
  const [state, action, pending] = useActionState(updateChargesAction, null as any);
  const optional = chargeTypes.filter((charge) => charge.key !== "HOUSE_RENT");
  const currentByKey = new Map(currentCharges.map((charge) => [charge.key || charge.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_"), charge]));
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(optional.map((charge) => [charge.key, currentByKey.has(charge.key)]))
  );
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(optional.map((charge) => [charge.key, ((currentByKey.get(charge.key)?.amount ?? charge.defaultAmount) / 100).toFixed(2)]))
  );
  const total = optional.reduce((sum, charge) => sum + (selected[charge.key] ? Number(amounts[charge.key] || 0) : 0), 0);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="effectiveMonth">Effective month</Label>
          <Input id="effectiveMonth" name="effectiveMonth" type="month" required defaultValue={new Date().toISOString().slice(0, 7)} />
        </div>
        <div>
          <Label htmlFor="charge-note">Reason (optional)</Label>
          <Input id="charge-note" name="note" placeholder="e.g. new service charge" />
        </div>
      </div>
      <div className="space-y-2 rounded-xl border border-line p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Charges (House Rent is billed separately)</p>
          <p className="text-sm font-semibold text-brand-800">Charges total: {formatMoneyLocalized(Math.round(total * 100), locale)}</p>
        </div>
        {optional.map((charge) => (
          <div key={charge.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-line/70 px-3 py-2">
            <input
              type="checkbox"
              name="chargeKey"
              value={charge.key}
              checked={!!selected[charge.key]}
              onChange={(event) => setSelected((current) => ({ ...current, [charge.key]: event.target.checked }))}
              className="h-4 w-4 accent-brand-600"
              aria-label={charge.name}
            />
            <span className="flex-1 text-sm font-medium">{charge.name}</span>
            <input type="hidden" name={`chargeName_${charge.key}`} value={charge.name} />
            <input type="hidden" name={`chargeKind_${charge.key}`} value={charge.kind} />
            <Input
              name={`chargeAmount_${charge.key}`}
              type="number"
              min="0"
              step="0.01"
              value={amounts[charge.key] ?? "0.00"}
              onChange={(event) => setAmounts((current) => ({ ...current, [charge.key]: event.target.value }))}
              aria-label={`${charge.name} amount`}
              className="w-28"
            />
          </div>
        ))}
        {optional.length === 0 && <p className="text-xs text-ink-muted">No optional charge types configured.</p>}
      </div>
      <p className="text-xs text-ink-muted">Invoices already issued for that month or later are never changed - pick a later month if needed.</p>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" loading={pending}>Schedule change</Button>
    </form>
  );
}
