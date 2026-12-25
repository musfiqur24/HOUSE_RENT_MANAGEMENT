"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { setTenantActiveAction } from "@/modules/tenancies/actions";

function TenantAccessForm({ tenancyId, active, onSuccess }: { tenancyId: string; active: boolean; onSuccess: () => void }) {
  const [state, action, pending] = useActionState(setTenantActiveAction, null);
  const toast = useToast();
  const router = useRouter();
  const handledState = useRef<unknown>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || (active ? "Tenant activated" : "Tenant deactivated"));
      onSuccess();
      router.refresh();
    } else {
      toast.error(state.error || "Could not update tenant access");
    }
  }, [state, toast, onSuccess, router, active]);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="tenancyId" value={tenancyId} />
      <input type="hidden" name="active" value={String(active)} />
      <p className="text-sm text-slate-600">
        {active
          ? "The tenant will be able to log in again with their current password. Old sessions stay signed out."
          : "The tenant will be signed out everywhere and cannot log in. The tenancy, invoices and payment history are kept."}
      </p>
      
      <FormActions>
        <Button type="submit" variant={active ? "primary" : "danger"} loading={pending}>
          {active ? "Activate tenant" : "Deactivate tenant"}
        </Button>
      </FormActions>
    </form>
  );
}

/** Activate / Deactivate a tenant login (account access only — never touches tenancy data). */
export function TenantAccessToggle({ tenancyId, isActive }: { tenancyId: string; isActive: boolean }) {
  const [open, setOpen] = useState(false);
  const nextActive = !isActive;

  return (
    <>
      <Button
        type="button"
        variant={isActive ? "danger" : "secondary"}
        className="min-h-9 px-3 py-1.5 text-xs"
        onClick={() => setOpen(true)}
      >
        {isActive ? "Deactivate" : "Activate"}
      </Button>
      <Modal
        title={nextActive ? "Activate tenant" : "Deactivate tenant"}
        description={
          nextActive
            ? "The tenant can log in again. Previous sessions stay signed out."
            : "This ends the tenant's current sessions immediately."
        }
        open={open}
        onOpenChange={setOpen}
        size="form"
        sheetOnMobile
      >
        <TenantAccessForm tenancyId={tenancyId} active={nextActive} onSuccess={() => setOpen(false)} />
      </Modal>
    </>
  );
}
