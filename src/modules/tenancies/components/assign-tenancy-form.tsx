"use client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { assignTenancyAction } from "@/modules/tenancies/actions";
import { Button, Input, Label, NumberInput, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { useToast } from "@/components/ui/toast";
import { formatMoney } from "@/lib/money";
import { DocumentUploadField } from "./document-upload-field";

type ApartmentOption = {
  id: string;
  code: string;
  buildingId: string;
  rent: number;
  charges: { key?: string; name: string; amount: number }[];
  lastTenancyEndDate?: string | null;
};

export function AssignTenancyForm({ buildings, apartments, onSuccess }: { buildings: { id: string; name: string }[]; apartments: ApartmentOption[]; onSuccess?: () => void }) {
  const [state, action, pending] = useActionState(assignTenancyAction, null as any);
  const toast = useToast();
  const handledState = useRef<unknown>(null);
  const [buildingId, setBuildingId] = useState("");
  const [apartmentId, setApartmentId] = useState("");

  const buildingApartments = useMemo(() => apartments.filter((apartment) => apartment.buildingId === buildingId), [apartments, buildingId]);
  const selected = buildingApartments.find((apartment) => apartment.id === apartmentId);
  const breakdown = selected?.charges ?? [];
  const total = breakdown.reduce((sum, charge) => sum + charge.amount, 0);
  const previousEnd = selected?.lastTenancyEndDate ? new Date(selected.lastTenancyEndDate) : null;
  const earliestStartMonth = previousEnd ? new Date(previousEnd.getFullYear(), previousEnd.getMonth() + 1, 1) : null;

  // On success the parent closes the modal; credentials go in a sticky toast
  // (duration 0 = stays until dismissed) because the password is shown only once.
  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (state?.ok) {
      toast.success(
        `Tenancy assigned. Phone: ${state.data.userPhone} · Temporary password: ${state.data.generatedPassword} — copy it now, shown once.`,
        0
      );
      onSuccess?.();
    } else if (state) {
      toast.error(state.error || "Could not assign the tenant");
    }
  }, [state, toast, onSuccess]);

  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="buildingFilter">Property</Label>
          <Select
            id="buildingFilter"
            required
            value={buildingId}
            onChange={(event) => {
              setBuildingId(event.target.value);
              setApartmentId("");
            }}
          >
            <option value="" disabled>Select property</option>
            {buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
          </Select>
        </div>
        <div>
          <Label htmlFor="apartmentId">Apartment</Label>
          <Select
            id="apartmentId"
            name="apartmentId"
            required
            value={apartmentId}
            onChange={(event) => setApartmentId(event.target.value)}
            disabled={!buildingId}
          >
            <option value="" disabled>{buildingId ? (buildingApartments.length ? "Select vacant apartment" : "No vacant apartments in this property") : "Select a property first"}</option>
            {buildingApartments.map((apartment) => (
              <option key={apartment.id} value={apartment.id}>{apartment.code} (rent {(apartment.rent / 100).toFixed(2)})</option>
            ))}
          </Select>
          {previousEnd && earliestStartMonth && (
            <p className="mt-1 text-xs text-amber-700">
              Previous tenancy ended on {previousEnd.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} — start date must be in{" "}
              {earliestStartMonth.toLocaleDateString(undefined, { month: "long", year: "numeric" })} or later.
            </p>
          )}
        </div>

        {selected && (
          <div className="rounded-xl border border-line p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Rent breakdown · {selected.code}</p>
              <p className="text-sm font-semibold text-brand-800">Total: {formatMoney(total)}</p>
            </div>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {breakdown.map((charge, index) => (
                <li key={`${charge.key || charge.name}-${index}`} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate">{charge.name}</span>
                  <span className="shrink-0 tabular-nums">{formatMoney(charge.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-muted">Reflects the apartment&apos;s current rent and charges; increases or reductions appear here automatically.</p>
          </div>
        )}

        <DocumentUploadField />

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
          <Label htmlFor="deposit">Security deposit</Label>
          <NumberInput id="deposit" name="deposit" step="0.01" min="0" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="billingDay">Billing day</Label>
          <NumberInput id="billingDay" name="billingDay" min={1} max={28} defaultValue={1} />
        </div>
        <div>
          <Label htmlFor="dueDay">Due day</Label>
          <NumberInput id="dueDay" name="dueDay" min={1} max={28} defaultValue={10} />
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
          <NumberInput id="familyMembers" name="familyMembers" min={0} defaultValue={1} />
        </div>
      </div>
      <div>
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} />
      </div>
      
      <FormActions>
        <Button type="submit" loading={pending}>Assign tenant</Button>
      </FormActions>
    </form>
  );
}
