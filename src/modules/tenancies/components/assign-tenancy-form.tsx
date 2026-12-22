"use client";
import { useActionState } from "react";
import { assignTenancyAction } from "@/modules/tenancies/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";

export function AssignTenancyForm({ apartments }: { apartments: { id: string; code: string; rent: string }[] }) {
  const [state, action, pending] = useActionState(assignTenancyAction, null as any);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="apartmentId">Apartment</Label>
          <Select id="apartmentId" name="apartmentId" required defaultValue="">
            <option value="" disabled>Select vacant apartment</option>
            {apartments.map((a) => <option key={a.id} value={a.id}>{a.code} (rent {a.rent})</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="startDate">Start date</Label>
          <Input id="startDate" name="startDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
        <div>
          <Label htmlFor="leaseEndDate">Lease end date (optional)</Label>
          <Input id="leaseEndDate" name="leaseEndDate" type="date" />
        </div>
        <div>
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" name="fullName" required />
        </div>
        <div>
          <Label htmlFor="phone">Phone (login ID)</Label>
          <Input id="phone" name="phone" type="tel" required />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" />
        </div>
        <div>
          <Label htmlFor="nationalId">National ID / Passport</Label>
          <Input id="nationalId" name="nationalId" />
        </div>
        <div>
          <Label htmlFor="monthlyRent">Monthly rent</Label>
          <Input id="monthlyRent" name="monthlyRent" type="number" step="0.01" min="0" required defaultValue={apartments[0]?.rent || "0"} />
        </div>
        <div>
          <Label htmlFor="deposit">Security deposit</Label>
          <Input id="deposit" name="deposit" type="number" step="0.01" min="0" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="billingDay">Billing day</Label>
          <Input id="billingDay" name="billingDay" type="number" min={1} max={28} defaultValue={1} />
        </div>
        <div>
          <Label htmlFor="dueDay">Due day</Label>
          <Input id="dueDay" name="dueDay" type="number" min={1} max={28} defaultValue={10} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="charges">Recurring charges (e.g. Water:200,Electricity:500)</Label>
          <Input id="charges" name="charges" placeholder="Water:200,Gas:100,Internet:500" />
        </div>
        <div>
          <Label htmlFor="address">Permanent address</Label>
          <Input id="address" name="address" />
        </div>
        <div>
          <Label htmlFor="occupation">Occupation</Label>
          <Input id="occupation" name="occupation" />
        </div>
        <div>
          <Label htmlFor="emergencyName">Emergency contact name</Label>
          <Input id="emergencyName" name="emergencyName" />
        </div>
        <div>
          <Label htmlFor="emergencyPhone">Emergency contact phone</Label>
          <Input id="emergencyPhone" name="emergencyPhone" />
        </div>
        <div>
          <Label htmlFor="emergencyRelation">Relation</Label>
          <Input id="emergencyRelation" name="emergencyRelation" />
        </div>
        <div>
          <Label htmlFor="familyMembers">Family members</Label>
          <Input id="familyMembers" name="familyMembers" type="number" min={0} defaultValue={1} />
        </div>
      </div>
      <div>
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} />
      </div>
      {state && !state.ok && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && (
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">{state.message}</p>
          <p className="mt-2">Tenant phone: <strong>{state.data.userPhone}</strong></p>
          <p>Temporary password (shown once): <strong className="font-mono text-base">{state.data.generatedPassword}</strong></p>
        </div>
      )}
      <Button type="submit" disabled={pending}>{pending ? "Assigning..." : "Assign tenant"}</Button>
    </form>
  );
}
