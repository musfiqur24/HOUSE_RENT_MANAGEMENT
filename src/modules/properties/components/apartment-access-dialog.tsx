"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button, Input, Label } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { updateApartmentAccessAction } from "@/modules/properties/actions";

function ApartmentAccessForm({ apartmentId, onSuccess }: { apartmentId: string; onSuccess: () => void }) {
  const [state, action, pending] = useActionState(updateApartmentAccessAction, null);
  const toast = useToast();
  const handledState = useRef<any>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || "Password updated");
      onSuccess();
    } else {
      toast.error(state.error || "Could not update the password");
    }
  }, [state, toast, onSuccess]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="apartmentId" value={apartmentId} />
      <div>
        <Label htmlFor={`access-password-${apartmentId}`}>New password</Label>
        <Input id={`access-password-${apartmentId}`} name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
      </div>
      <FormActions>
        <Button type="submit" loading={pending}>Save password</Button>
      </FormActions>
    </form>
  );
}

/** Admin-managed tenant portal password for one apartment. The login id is fixed. */
export function ApartmentAccessDialog({ apartmentId, accessId, trigger }: { apartmentId: string; accessId: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Modal
      title="Change portal password"
      description="Tenants sign in with the apartment login ID and this password. It rotates automatically when a tenancy ends."
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
      size="form"
      sheetOnMobile
    >
      <p className="mb-3 text-sm">
        Login ID: <span className="font-mono font-medium">{accessId}</span>
      </p>
      <ApartmentAccessForm apartmentId={apartmentId} onSuccess={() => setOpen(false)} />
    </Modal>
  );
}
