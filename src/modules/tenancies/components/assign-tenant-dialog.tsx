"use client";

import { useCallback, useState } from "react";
import { UserPlus } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { AssignTenancyForm } from "./assign-tenancy-form";

type AssignTenancyFormProps = Parameters<typeof AssignTenancyForm>[0];

/** Controlled Assign-tenant modal so the form can close it on success (toast shows the credentials). */
export function AssignTenantDialog({ buildings, apartments }: AssignTenancyFormProps) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <Modal
      open={open}
      onOpenChange={setOpen}
      title="Assign a tenant"
      description="Create the tenant login and activate the tenancy."
      size="lg"
      trigger={
        <>
          <UserPlus className="mr-2 h-4 w-4" /> Assign tenant
        </>
      }
    >
      <AssignTenancyForm buildings={buildings} apartments={apartments} onSuccess={close} />
    </Modal>
  );
}
