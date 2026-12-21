"use client";
import { useActionState } from "react";
import { generateInvoiceAction } from "@/modules/billing/actions";
import { Button, Input, Label, Select } from "@/components/ui/primitives";

export function GenerateInvoiceForm({ tenancies }: { tenancies: { id: string; label: string }[] }) {
  const [state, action, pending] = useActionState(generateInvoiceAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="tenancyId">Active tenancy</Label>
        <Select id="tenancyId" name="tenancyId" required defaultValue="">
          <option value="" disabled>Select tenancy</option>
          {tenancies.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </Select>
      </div>
      <div>
        <Label htmlFor="period">Period (YYYY-MM)</Label>
        <Input id="period" name="period" placeholder="2026-12" pattern="^\d{4}-\d{2}$" />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Generating..." : "Generate draft"}</Button>
    </form>
  );
}
