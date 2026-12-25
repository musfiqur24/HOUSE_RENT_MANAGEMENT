"use client";
import { useActionState, useEffect, useRef } from "react";
import { createFloorAction } from "@/modules/properties/actions";
import { Button, Input, Label, NumberInput } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { useToast } from "@/components/ui/toast";
import { useModalClose } from "@/components/ui/modal";

export function CreateFloorForm({ buildingId, onSuccess }: { buildingId: string; onSuccess?: () => void }) {
  const [state, action, pending] = useActionState(createFloorAction, null);
  const toast = useToast();
  const closeModal = useModalClose();
  const handledState = useRef<any>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || "Floor created");
      closeModal?.();
      onSuccess?.();
    } else {
      toast.error(state.error || "Could not create the floor");
    }
  }, [state, toast, onSuccess, closeModal]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="buildingId" value={buildingId} />
      <div>
        <Label htmlFor="label">Floor label</Label>
        <Input id="label" name="label" placeholder="e.g. Ground / 1st / 2nd" required />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="order">Order</Label>
          <NumberInput id="order" name="order" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="apartmentCount">Maximum apartments</Label>
          <NumberInput id="apartmentCount" name="apartmentCount" min={0} max={500} defaultValue={4} />
        </div>
      </div>
      <FormActions>
        <Button type="submit" loading={pending}>Add floor</Button>
      </FormActions>
    </form>
  );
}
