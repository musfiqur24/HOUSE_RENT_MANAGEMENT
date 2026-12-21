"use client";
import { useActionState } from "react";
import { createApartmentAction, bulkGenerateApartmentsAction } from "@/modules/properties/actions";
import { Button, Input, Label, Textarea } from "@/components/ui/primitives";

export function CreateApartmentForm({ buildingId, floorId }: { buildingId: string; floorId: string }) {
  const [state, action, pending] = useActionState(createApartmentAction, null as any);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="buildingId" value={buildingId} />
      <input type="hidden" name="floorId" value={floorId} />
      <div>
        <Label htmlFor="unitCode">Unit code</Label>
        <Input id="unitCode" name="unitCode" required placeholder="e.g. GV-G-A01" />
      </div>
      <div>
        <Label htmlFor="defaultRent">Monthly rent</Label>
        <Input id="defaultRent" name="defaultRent" type="number" step="0.01" min="0" defaultValue={0} />
      </div>
      <div>
        <Label htmlFor="bedrooms">Bedrooms</Label>
        <Input id="bedrooms" name="bedrooms" type="number" min="0" defaultValue={1} />
      </div>
      <div>
        <Label htmlFor="bathrooms">Bathrooms</Label>
        <Input id="bathrooms" name="bathrooms" type="number" min="0" defaultValue={1} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600 sm:col-span-2">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700 sm:col-span-2">{state.message}</p>}
      <div className="sm:col-span-2"><Button type="submit" disabled={pending}>{pending ? "Saving..." : "Add apartment"}</Button></div>
    </form>
  );
}

export function BulkGenerateForm({ buildingId, floorId }: { buildingId: string; floorId: string }) {
  const [state, action, pending] = useActionState(bulkGenerateApartmentsAction, null as any);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-4 sm:items-end">
      <input type="hidden" name="buildingId" value={buildingId} />
      <input type="hidden" name="floorId" value={floorId} />
      <div>
        <Label htmlFor="count">Number of apartments</Label>
        <Input id="count" name="count" type="number" min={1} max={50} defaultValue={4} required />
      </div>
      <div>
        <Label htmlFor="startNumber">Start number</Label>
        <Input id="startNumber" name="startNumber" type="number" min={1} defaultValue={1} />
      </div>
      <div>
        <Label htmlFor="bulkRent">Monthly rent</Label>
        <Input id="bulkRent" name="defaultRent" type="number" step="0.01" min="0" defaultValue={0} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Generating..." : "Generate"}</Button>
      {state && !state.ok && <p className="text-sm text-red-600 sm:col-span-4">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700 sm:col-span-4">{state.message}</p>}
    </form>
  );
}
