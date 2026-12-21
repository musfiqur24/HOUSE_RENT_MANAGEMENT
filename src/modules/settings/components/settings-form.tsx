"use client";

import { useActionState } from "react";
import { updateSettingsAction } from "@/modules/settings/actions";
import { Button, Card, CardContent, CardHeader, Input, Label, Textarea } from "@/components/ui/primitives";

type SettingsFormProps = {
  values: {
    orgName: string;
    currency: string;
    timezone: string;
    billingDay: number;
    dueDay: number;
    lateFeePercent: number;
    graceDays: number;
    utilityCatalog: string;
    templateReminder: string;
    templateReceived: string;
    templateOverdue: string;
  };
};

export function SettingsForm({ values }: SettingsFormProps) {
  const [state, action, pending] = useActionState(updateSettingsAction, null as any);
  return (
    <form action={action} className="space-y-6">
      <Card>
        <CardHeader><h2 className="font-semibold">Organization</h2></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="orgName">Organization name</Label><Input id="orgName" name="orgName" defaultValue={values.orgName} required /></div>
          <div><Label htmlFor="currency">Currency code</Label><Input id="currency" name="currency" defaultValue={values.currency} required /></div>
          <div><Label htmlFor="timezone">Timezone</Label><Input id="timezone" name="timezone" defaultValue={values.timezone} required /></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><h2 className="font-semibold">Billing defaults</h2></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="billingDay">Billing day</Label><Input id="billingDay" name="billingDay" type="number" min={1} max={28} defaultValue={values.billingDay} /></div>
          <div><Label htmlFor="dueDay">Due day</Label><Input id="dueDay" name="dueDay" type="number" min={1} max={28} defaultValue={values.dueDay} /></div>
          <div><Label htmlFor="lateFeePercent">Late fee percent</Label><Input id="lateFeePercent" name="lateFeePercent" type="number" min={0} step="0.01" defaultValue={values.lateFeePercent} /></div>
          <div><Label htmlFor="graceDays">Grace days</Label><Input id="graceDays" name="graceDays" type="number" min={0} defaultValue={values.graceDays} /></div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><h2 className="font-semibold">Utility catalog</h2></CardHeader>
        <CardContent>
          <Label htmlFor="utilityCatalog">One per line as Name:Amount:FIXED|VARIABLE (comma separated)</Label>
          <Textarea id="utilityCatalog" name="utilityCatalog" rows={3} defaultValue={values.utilityCatalog} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><h2 className="font-semibold">Message templates</h2></CardHeader>
        <CardContent className="space-y-4">
          <div><Label htmlFor="templateReminder">Rent reminder</Label><Textarea id="templateReminder" name="templateReminder" rows={2} defaultValue={values.templateReminder} /></div>
          <div><Label htmlFor="templateReceived">Payment received</Label><Textarea id="templateReceived" name="templateReceived" rows={2} defaultValue={values.templateReceived} /></div>
          <div><Label htmlFor="templateOverdue">Overdue notice</Label><Textarea id="templateOverdue" name="templateOverdue" rows={2} defaultValue={values.templateOverdue} /></div>
          <p className="text-xs text-slate-500">Placeholders: {'{{tenantName}}'}, {'{{unit}}'}, {'{{amountDue}}'}, {'{{dueDate}}'}, {'{{month}}'}</p>
        </CardContent>
      </Card>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Save settings"}</Button>
    </form>
  );
}
