"use client";
import { useActionState } from "react";
import { endTenancyAction, updateLeaseAction } from "@/modules/tenancies/actions";
import { Button, Input, Label } from "@/components/ui/primitives";

export function EndTenancyForm({ tenancyId }: { tenancyId: string }) {
  const [state, action, pending] = useActionState(endTenancyAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="endDate">Move-out date</Label>
          <Input id="endDate" name="endDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
        <div>
          <Label htmlFor="endReason">Reason</Label>
          <Input id="endReason" name="endReason" placeholder="Optional" />
        </div>
        <div>
          <Label htmlFor="depositRefund">Deposit refund</Label>
          <Input id="depositRefund" name="depositRefund" type="number" min="0" step="0.01" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="deductions">Deductions</Label>
          <Input id="deductions" name="deductions" type="number" min="0" step="0.01" defaultValue={0} />
        </div>
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" variant="danger" disabled={pending}>{pending ? "Ending..." : "End tenancy & revoke access"}</Button>
    </form>
  );
}

export function UpdateLeaseForm({ tenancyId, currentRentMinor }: { tenancyId: string; currentRentMinor: number }) {
  const [state, action, pending] = useActionState(updateLeaseAction, null as any);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3 sm:items-end">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div>
        <Label htmlFor="monthlyRent">New monthly rent</Label>
        <Input id="monthlyRent" name="monthlyRent" type="number" min="0" step="0.01" defaultValue={(currentRentMinor / 100).toFixed(2)} />
      </div>
      <div>
        <Label htmlFor="effectiveFrom">Effective from</Label>
        <Input id="effectiveFrom" name="effectiveFrom" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Update rent"}</Button>
      {state && !state.ok && <p className="text-sm text-red-600 sm:col-span-3">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700 sm:col-span-3">{state.message}</p>}
    </form>
  );
}
