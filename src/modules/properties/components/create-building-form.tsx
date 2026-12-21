"use client";
import { useActionState } from "react";
import { createBuildingAction } from "@/modules/properties/actions";
import { Button, Input, Label, Textarea } from "@/components/ui/primitives";

export function CreateBuildingForm() {
  const [state, action, pending] = useActionState(createBuildingAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="name">Building name</Label>
        <Input id="name" name="name" required placeholder="e.g. Green View House" />
      </div>
      <div>
        <Label htmlFor="address">Address</Label>
        <Input id="address" name="address" placeholder="Address (optional)" />
      </div>
      <div>
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} placeholder="Notes (optional)" />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Add building"}</Button>
    </form>
  );
}
