"use client";

import { useActionState } from "react";
import { updateSettingsAction } from "@/modules/settings/actions";
import { Button, Input, Label, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";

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
    <form action={action} className="space-y-8">
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Organization</h3>
          <p className="text-xs text-slate-500">Shown on invoices, receipts and messages.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="orgName">Organization name</Label><Input id="orgName" name="orgName" defaultValue={values.orgName} required /></div>
          <div><Label htmlFor="currency">Currency code</Label><Input id="currency" name="currency" defaultValue={values.currency} required /></div>
          <div><Label htmlFor="timezone">Timezone</Label><Input id="timezone" name="timezone" defaultValue={values.timezone} required /></div>
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-100 pt-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Billing defaults</h3>
          <p className="text-xs text-slate-500">Applied when a tenancy does not override them.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><Label htmlFor="billingDay">Billing day</Label><Input id="billingDay" name="billingDay" type="number" min={1} max={28} defaultValue={values.billingDay} /></div>
          <div><Label htmlFor="dueDay">Due day</Label><Input id="dueDay" name="dueDay" type="number" min={1} max={28} defaultValue={values.dueDay} /></div>
          <div><Label htmlFor="lateFeePercent">Late fee percent</Label><Input id="lateFeePercent" name="lateFeePercent" type="number" min={0} step="0.01" defaultValue={values.lateFeePercent} /></div>
          <div><Label htmlFor="graceDays">Grace days</Label><Input id="graceDays" name="graceDays" type="number" min={0} defaultValue={values.graceDays} /></div>
        </div>
      </section>

      <section className="space-y-3 border-t border-slate-100 pt-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Utility catalog</h3>
          <p className="text-xs text-slate-500">Reusable charges for new tenancies.</p>
        </div>
        <div>
          <Label htmlFor="utilityCatalog">Name:Amount:FIXED|VARIABLE (comma separated)</Label>
          <Textarea id="utilityCatalog" name="utilityCatalog" rows={3} defaultValue={values.utilityCatalog} />
        </div>
      </section>

      <section className="space-y-4 border-t border-slate-100 pt-6">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Message templates</h3>
          <p className="text-xs text-slate-500">Used for reminders and payment notices.</p>
        </div>
        <div><Label htmlFor="templateReminder">Rent reminder</Label><Textarea id="templateReminder" name="templateReminder" rows={2} defaultValue={values.templateReminder} /></div>
        <div><Label htmlFor="templateReceived">Payment received</Label><Textarea id="templateReceived" name="templateReceived" rows={2} defaultValue={values.templateReceived} /></div>
        <div><Label htmlFor="templateOverdue">Overdue notice</Label><Textarea id="templateOverdue" name="templateOverdue" rows={2} defaultValue={values.templateOverdue} /></div>
        <p className="text-xs text-slate-500">Placeholders: {"{{tenantName}}"}, {"{{unit}}"}, {"{{amountDue}}"}, {"{{dueDate}}"}, {"{{month}}"}</p>
      </section>

      <FormActions className="justify-between">
        <div className="min-w-0">
          {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
          {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
        </div>
        <Button type="submit" loading={pending}>Save settings</Button>
      </FormActions>
    </form>
  );
}
