"use client";
import { useActionState, useEffect, useRef } from "react";
import { createBuildingAction } from "@/modules/properties/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { useToast } from "@/components/ui/toast";
import { useModalClose } from "@/components/ui/modal";

export function CreateBuildingForm({ admins, onSuccess }: { admins?: { id: string; name: string; phone: string }[]; onSuccess?: () => void }) {
  const [state, action, pending] = useActionState(createBuildingAction, null);
  const toast = useToast();
  const closeModal = useModalClose();
  const handledState = useRef<any>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || "Building created");
      closeModal?.();
      onSuccess?.();
    } else {
      toast.error(state.error || "Could not create the building");
    }
  }, [state, toast, onSuccess, closeModal]);

  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="name">Building name</Label>
        <Input id="name" name="name" required placeholder="e.g. Green View House" />
      </div>
      {admins && admins.length > 0 && (
        <div>
          <Label htmlFor="ownerId">Assign to admin</Label>
          <Select id="ownerId" name="ownerId" defaultValue="">
            <option value="">Me (super admin)</option>
            {admins.map((a) => (
              <option key={a.id} value={a.id}>{a.name} · {a.phone}</option>
            ))}
          </Select>
        </div>
      )}
      <div>
        <Label htmlFor="address">Address</Label>
        <Input id="address" name="address" placeholder="Address (optional)" />
      </div>
      <div>
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} placeholder="Notes (optional)" />
      </div>
      <FormActions>
        <Button type="submit" loading={pending}>Add building</Button>
      </FormActions>
    </form>
  );
}
