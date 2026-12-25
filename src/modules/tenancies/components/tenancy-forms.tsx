"use client";
import { useActionState, useState } from "react";
import { endTenancyAction, updateLeaseAction } from "@/modules/tenancies/actions";
import { Button, Input, Label, NumberInput, Select } from "@/components/ui/primitives";
import { useActionToast } from "@/components/ui/toast";

export function EndTenancyForm({ tenancyId }: { tenancyId: string }) {
  const [state, action, pending] = useActionState(endTenancyAction, null as any);
  useActionToast(state);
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
          <NumberInput id="depositRefund" name="depositRefund" min="0" step="0.01" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="deductions">Deductions</Label>
          <NumberInput id="deductions" name="deductions" min="0" step="0.01" defaultValue={0} />
        </div>
      </div>
      
      
      <Button type="submit" variant="danger" loading={pending}>End tenancy & revoke access</Button>
    </form>
  );
}

export function UpdateLeaseForm({ tenancyId, currentRentMinor }: { tenancyId: string; currentRentMinor: number }) {
  const [state, action, pending] = useActionState(updateLeaseAction, null as any);
  useActionToast(state);
  const [mode, setMode] = useState<"FIXED" | "PERCENT">("FIXED");
  const [value, setValue] = useState("");
  const current = currentRentMinor / 100;
  const delta = mode === "PERCENT" ? (current * Number(value || 0)) / 100 : Number(value || 0);
  const preview = Math.max(0, current + delta);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="mode">Change type</Label>
          <Select id="mode" name="mode" value={mode} onChange={(event) => setMode(event.target.value === "PERCENT" ? "PERCENT" : "FIXED")}>
            <option value="FIXED">Fixed amount (BDT)</option>
            <option value="PERCENT">Percentage (%)</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="value">{mode === "PERCENT" ? "Percent (+ increase / − decrease)" : "Amount (+ increase / − decrease)"}</Label>
          <NumberInput id="value" name="value" step="0.01" required value={value} onChange={(event) => setValue(event.target.value)} placeholder={mode === "PERCENT" ? "e.g. 5 or -5" : "e.g. 500 or -500"} />
        </div>
        <div>
          <Label htmlFor="effectiveMonth">Effective month</Label>
          <Input id="effectiveMonth" name="effectiveMonth" type="month" required defaultValue={new Date().toISOString().slice(0, 7)} />
        </div>
        <div>
          <Label htmlFor="note">Reason (optional)</Label>
          <Input id="note" name="note" placeholder="e.g. annual review" />
        </div>
      </div>
      <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
        Current rent: <strong>{current.toFixed(2)}</strong> → New rent: <strong>{preview.toFixed(2)}</strong>
        <span className="ml-1 text-xs text-brand-800">(preview from the current rent)</span>
      </p>
      
      
      <Button type="submit" loading={pending}>Update rent</Button>
    </form>
  );
}
