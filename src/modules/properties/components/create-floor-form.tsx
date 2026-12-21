"use client";
import { useActionState } from "react";
import { createFloorAction } from "@/modules/properties/actions";
import { Button, Input, Label } from "@/components/ui/primitives";

export function CreateFloorForm({ buildingId }: { buildingId: string }) {
  const [state, action, pending] = useActionState(createFloorAction, null as any);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_120px_auto] sm:items-end">
      <input type="hidden" name="buildingId" value={buildingId} />
      <div>
        <Label htmlFor="label">Floor label</Label>
        <Input id="label" name="label" placeholder="e.g. Ground / 1st / 2nd" required />
      </div>
      <div>
        <Label htmlFor="order">Order</Label>
        <Input id="order" name="order" type="number" defaultValue={0} />
      </div>
      <Button type="submit" disabled={pending}>{pending ? "Adding..." : "Add floor"}</Button>
      {state && !state.ok && <p className="text-sm text-red-600 sm:col-span-3">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700 sm:col-span-3">{state.message}</p>}
    </form>
  );
}
