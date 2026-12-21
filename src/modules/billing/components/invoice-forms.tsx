"use client";

import { useActionState } from "react";
import { applyAdjustmentAction, setVariableAmountAction } from "@/modules/billing/actions";
import { Button, Input, Label } from "@/components/ui/primitives";

export function VariableAmountForm({ invoiceId, name }: { invoiceId: string; name: string }) {
  const [state, action, pending] = useActionState(setVariableAmountAction, null as any);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <input type="hidden" name="name" value={name} />
      <div className="flex-1">
        <Label htmlFor={`amount-${name}`}>{name} amount</Label>
        <Input id={`amount-${name}`} name="amount" type="number" min="0" step="0.01" defaultValue="0" required />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
    </form>
  );
}

export function AdjustmentForm({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(applyAdjustmentAction, null as any);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[120px_1fr_auto] sm:items-end">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <div>
        <Label htmlFor="adjustmentAmount">Amount (- for discount)</Label>
        <Input id="adjustmentAmount" name="amount" type="number" step="0.01" defaultValue="0" required />
      </div>
      <div>
        <Label htmlFor="adjustmentNote">Note</Label>
        <Input id="adjustmentNote" name="note" placeholder="Reason" />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Applying..." : "Apply"}</Button>
      {state && !state.ok && <p className="text-sm text-red-600 sm:col-span-3">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700 sm:col-span-3">{state.message}</p>}
    </form>
  );
}
