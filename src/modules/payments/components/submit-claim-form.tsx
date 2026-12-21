"use client";
import { useActionState } from "react";
import { submitPaymentClaimAction } from "@/modules/payments/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";

export function SubmitClaimForm() {
  const [state, action, pending] = useActionState(submitPaymentClaimAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="amount">Amount paid</Label>
          <Input id="amount" name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
        </div>
        <div>
          <Label htmlFor="method">Payment method</Label>
          <Select id="method" name="method" defaultValue="MOBILE_WALLET">
            <option value="MOBILE_WALLET">Mobile wallet</option>
            <option value="BANK">Bank transfer</option>
            <option value="CASH">Cash</option>
            <option value="ONLINE">Online</option>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="transactionId">Transaction ID / reference</Label>
        <Input id="transactionId" name="transactionId" required placeholder="e.g. TXN123456" />
      </div>
      <div>
        <Label htmlFor="note">Note (optional)</Label>
        <Textarea id="note" name="note" rows={2} />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Submitting..." : "Submit payment claim"}</Button>
    </form>
  );
}
