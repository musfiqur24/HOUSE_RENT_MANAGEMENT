"use client";
import { useLocale } from "next-intl";
import { useState } from "react";
import { NumberInput } from "@/components/ui/primitives";
import { formatMoneyLocalized } from "@/lib/format";

export type ChargeOption = { key: string; name: string; kind: "FIXED" | "VARIABLE"; defaultAmount: number };
export type ChargeValue = { key: string; name: string; type: "FIXED" | "VARIABLE"; amount: number };

/** Recurring charges for one apartment (House Rent is required and mirrors the unit rent). */
export function ApartmentChargesFields({ chargeTypes, initial = [] }: { chargeTypes: ChargeOption[]; initial?: ChargeValue[] }) {
  const locale = useLocale();
  const initialByKey = new Map(initial.map((charge) => [charge.key, charge]));
  const houseRent = chargeTypes.find((charge) => charge.key === "HOUSE_RENT");
  const optionalCharges = chargeTypes.filter((charge) => charge.key !== "HOUSE_RENT");
  const [selected, setSelected] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(chargeTypes.filter((charge) => initialByKey.has(charge.key)).map((charge) => [charge.key, true]))
  );
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      chargeTypes.map((charge) => {
        const stored = initialByKey.get(charge.key);
        return [charge.key, ((stored?.amount ?? charge.defaultAmount) / 100).toFixed(2)];
      })
    )
  );

  const total =
    Number(amounts[houseRent?.key || ""] || 0) +
    optionalCharges.reduce((sum, charge) => sum + (selected[charge.key] ? Number(amounts[charge.key] || 0) : 0), 0);

  const amountField = (charge: ChargeOption) => (
    <>
      <input type="hidden" name={`chargeName_${charge.key}`} value={charge.name} />
      <input type="hidden" name={`chargeKind_${charge.key}`} value={charge.kind} />
      <NumberInput
        name={`chargeAmount_${charge.key}`}
        min="0"
        step="0.01"
        value={amounts[charge.key] ?? "0.00"}
        onChange={(event) => setAmounts((current) => ({ ...current, [charge.key]: event.target.value }))}
        aria-label={`${charge.name} amount`}
        className="w-28"
      />
    </>
  );

  return (
    <div className="rounded-xl border border-line p-3 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Recurring charges</p>
          <p className="text-xs text-ink-muted">Defaults come from Settings - changes here apply to this apartment only.</p>
        </div>
        <p className="text-sm font-semibold text-brand-800">Monthly total: {formatMoneyLocalized(Math.round(total * 100), locale)}</p>
      </div>
      <div className="mt-3 space-y-2">
        {houseRent && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line/70 px-3 py-2">
            <input type="checkbox" checked disabled className="h-4 w-4 accent-brand-600" aria-label={`${houseRent.name} (required)`} />
            <span className="flex-1 text-sm font-medium">
              {houseRent.name} <span className="text-rose-600">*</span>
            </span>
            <input type="hidden" name="chargeKey" value={houseRent.key} />
            {amountField(houseRent)}
          </div>
        )}
        {optionalCharges.map((charge) => (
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
            {amountField(charge)}
          </div>
        ))}
        {optionalCharges.length === 0 && <p className="text-xs text-ink-muted">No optional charge types configured. Add them in Settings.</p>}
      </div>
    </div>
  );
}
