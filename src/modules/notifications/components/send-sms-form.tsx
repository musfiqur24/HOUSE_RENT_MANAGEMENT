"use client";
import { useActionState } from "react";
import { sendSmsAction } from "@/modules/notifications/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";

export function SendSmsForm() {
  const [state, action, pending] = useActionState(sendSmsAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="scope">Audience</Label>
          <Select id="scope" name="scope" defaultValue="ALL">
            <option value="ALL">All active tenants</option>
            <option value="SINGLE">Single phone</option>
            <option value="APARTMENT">Apartment ID</option>
            <option value="FLOOR">Floor ID</option>
            <option value="BUILDING">Building ID</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="phone">Phone (for single)</Label>
          <Input id="phone" name="phone" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="targetId">Target ID (for apartment/floor/building)</Label>
          <Input id="targetId" name="targetId" />
        </div>
      </div>
      <div>
        <Label htmlFor="body">Message</Label>
        <Textarea id="body" name="body" rows={4} required placeholder="Hi {{tenantName}}, rent of {{amountDue}} is due on {{dueDate}}." />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <FormActions>
        <Button type="submit" loading={pending}>Send SMS</Button>
      </FormActions>
    </form>
  );
}
