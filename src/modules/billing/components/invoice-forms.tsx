"use client";

import { useActionState } from "react";
import { applyAdjustmentAction, setVariableAmountAction } from "@/modules/billing/actions";
import { Button, Input, Label, NumberInput } from "@/components/ui/primitives";
import { useActionToast } from "@/components/ui/toast";

export function VariableAmountForm({ invoiceId, name, defaultAmountMinor }: { invoiceId: string; name: string; defaultAmountMinor?: number }) {
  const [state, action, pending] = useActionState(setVariableAmountAction, null as any);
  useActionToast(state);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <input type="hidden" name="name" value={name} />
      <div className="flex-1">
        <Label htmlFor={`amount-${name}`}>{name} amount</Label>
        <NumberInput id={`amount-${name}`} name="amount" min="0" step="0.01" defaultValue={defaultAmountMinor !== undefined ? (defaultAmountMinor / 100).toFixed(2) : "0"} required />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Save"}</Button>
      
      
    </form>
  );
}

export function AdjustmentForm({ invoiceId }: { invoiceId: string }) {
  const [state, action, pending] = useActionState(applyAdjustmentAction, null as any);
  useActionToast(state);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[120px_1fr_auto] sm:items-end">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <div>
        <Label htmlFor="adjustmentAmount">Amount (- for discount)</Label>
        <NumberInput id="adjustmentAmount" name="amount" step="0.01" defaultValue="0" required />
      </div>
      <div>
        <Label htmlFor="adjustmentNote">Note</Label>
        <Input id="adjustmentNote" name="note" placeholder="Reason" />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Applying..." : "Apply"}</Button>
      
      
    </form>
  );
}
