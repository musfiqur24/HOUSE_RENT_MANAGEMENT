"use client";

import { useActionState, useEffect, useRef } from "react";
import { createAdminAction } from "@/modules/admins/actions";
import { Button, Input, Label } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";

export function CreateAdminForm() {
  const [state, action, pending] = useActionState(createAdminAction, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-3">
      <div>
        <Label htmlFor="admin-name">Full name</Label>
        <Input id="admin-name" name="name" required placeholder="e.g. Ayesha Rahman" />
      </div>
      <div>
        <Label htmlFor="admin-phone">Phone number</Label>
        <Input id="admin-phone" name="phone" required placeholder="01XXXXXXXXX" />
      </div>
      <div>
        <Label htmlFor="admin-email">Email (optional)</Label>
        <Input id="admin-email" name="email" type="email" placeholder="admin@example.com" />
      </div>
      <div>
        <Label htmlFor="admin-password">Temporary password</Label>
        <Input id="admin-password" name="password" type="password" required minLength={8} placeholder="At least 8 characters" />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <FormActions>
        <Button type="submit" loading={pending}>Create admin</Button>
      </FormActions>
    </form>
  );
}
