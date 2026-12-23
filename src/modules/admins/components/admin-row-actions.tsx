"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { resetAdminPasswordAction, setAdminActiveAction } from "@/modules/admins/actions";
import { Button, Input, Label } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

/** Footer actions for one admin card: enable/disable and reset password side by side. */
export function AdminRowActions({ adminId, isActive }: { adminId: string; isActive: boolean }) {
  const [toggleState, toggleAction, togglePending] = useActionState(setAdminActiveAction, null);
  const [resetState, resetAction, resetPending] = useActionState(resetAdminPasswordAction, null);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const toast = useToast();
  const handledState = useRef<any>(null);
  const formId = `reset-password-${adminId}`;

  useEffect(() => {
    if (resetState === handledState.current) return;
    handledState.current = resetState;
    if (resetState?.ok) {
      setOpen(false);
      toast.success(resetState.message || "Password reset");
    } else if (resetState) {
      toast.error(resetState.error || "Could not reset the password");
    }
  }, [resetState, toast]);

  useEffect(() => {
    if (!toggleState) return;
    if (toggleState.ok) toast.success(isActive ? "Admin disabled" : "Admin enabled");
    else toast.error(toggleState.error || "Could not update the admin");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toggleState]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={toggleAction}>
        <input type="hidden" name="adminId" value={adminId} />
        <input type="hidden" name="isActive" value={isActive ? "false" : "true"} />
        <Button type="submit" variant={isActive ? "danger" : "primary"} loading={togglePending} className="min-h-9 px-3 py-1.5 text-xs">
          {isActive ? "Disable" : "Enable"}
        </Button>
      </form>

      <Modal
        title="Reset password"
        description="Set a temporary password. The admin must change it after signing in."
        trigger="Reset password"
        triggerVariant="secondary"
        triggerClassName="min-h-9 px-3 py-1.5 text-xs"
        size="form"
        sheetOnMobile
        open={open}
        onOpenChange={(value) => {
          if (value) setPassword("");
          setOpen(value);
        }}
        dirty={password.length > 0}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form={formId} loading={resetPending} disabled={password.length < 8 || resetPending}>Save</Button>
          </>
        )}
      >
        <form id={formId} action={resetAction} className="space-y-3">
          <input type="hidden" name="adminId" value={adminId} />
          <div>
            <Label htmlFor={formId}>New temporary password</Label>
            <Input
              id={formId}
              name="password"
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
            />
            {password.length > 0 && password.length < 8 && <p className="mt-1 text-xs text-red-600">Use at least 8 characters</p>}
          </div>
          {resetState && !resetState.ok && <p className="text-sm text-red-600">{resetState.error}</p>}
        </form>
      </Modal>

      {toggleState && !toggleState.ok && <p className="w-full text-xs text-red-600">{toggleState.error}</p>}
    </div>
  );
}
