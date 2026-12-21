"use client";
import { useActionState } from "react";
import { recordManualPaymentAction } from "@/modules/payments/actions";
import { Button, Input, Label, Select } from "@/components/ui/primitives";

export function RecordPaymentForm({ tenancies }: { tenancies: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(recordManualPaymentAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="tenancyId">Tenancy</Label>
        <Select id="tenancyId" name="tenancyId" required defaultValue="">
          <option value="" disabled>Select tenancy</option>
          {tenancies.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="amount">Amount</Label>
          <Input id="amount" name="amount" type="number" step="0.01" min="0.01" required />
        </div>
        <div>
          <Label htmlFor="method">Method</Label>
          <Select id="method" name="method" defaultValue="CASH">
            <option value="CASH">Cash</option>
            <option value="BANK">Bank</option>
            <option value="MOBILE_WALLET">Mobile wallet</option>
            <option value="ONLINE">Online</option>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="reference">Reference</Label>
        <Input id="reference" name="reference" placeholder="Optional" />
      </div>
      <div>
        <Label htmlFor="paidAt">Payment date</Label>
        <Input id="paidAt" name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message} · Receipt {state.data.receiptNo}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Record payment"}</Button>
    </form>
  );
}
