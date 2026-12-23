"use client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { assignTenancyAction } from "@/modules/tenancies/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { formatMoney } from "@/lib/money";

type ApartmentOption = {
  id: string;
  code: string;
  buildingId: string;
  rent: number;
  charges: { key?: string; name: string; amount: number }[];
};

export function AssignTenancyForm({ buildings, apartments }: { buildings: { id: string; name: string }[]; apartments: ApartmentOption[] }) {
  const [state, action, pending] = useActionState(assignTenancyAction, null as any);
  const [buildingId, setBuildingId] = useState("");
  const [apartmentId, setApartmentId] = useState("");
  const [documentName, setDocumentName] = useState("");
  const [documentUrl, setDocumentUrl] = useState("");
  const previewUrl = useRef("");

  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);

  const buildingApartments = useMemo(() => apartments.filter((apartment) => apartment.buildingId === buildingId), [apartments, buildingId]);
  const selected = buildingApartments.find((apartment) => apartment.id === apartmentId);
  const breakdown = selected?.charges ?? [];
  const total = breakdown.reduce((sum, charge) => sum + charge.amount, 0);

  const handleDocument = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = file ? URL.createObjectURL(file) : "";
    setDocumentUrl(previewUrl.current);
    setDocumentName(file?.name || "");
  };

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

        <div className="sm:col-span-2">
          <Label htmlFor="document">Tenant document (PDF, optional)</Label>
          <Input id="document" name="document" type="file" accept="application/pdf" onChange={handleDocument} />
          {documentUrl && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="truncate">{documentName}</span>
              <a href={documentUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-700 hover:underline">View PDF</a>
            </p>
          )}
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
      <FormActions>
        <Button type="submit" loading={pending}>Assign tenant</Button>
      </FormActions>
    </form>
  );
}
