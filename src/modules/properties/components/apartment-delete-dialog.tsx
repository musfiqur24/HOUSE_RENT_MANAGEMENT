"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/primitives";
import { archiveApartmentAction } from "@/modules/properties/actions";

/** Confirm-and-delete (archive) for one apartment. */
export function ApartmentDeleteDialog({
  apartmentId,
  unitCode,
  redirectTo,
  triggerClassName,
  trigger,
}: {
  apartmentId: string;
  unitCode: string;
  redirectTo?: string;
  triggerClassName?: string;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startDelete] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const handleDelete = () => {
    const formData = new FormData();
    formData.set("apartmentId", apartmentId);
    startDelete(async () => {
      const result: any = await archiveApartmentAction(null, formData);
      if (result?.ok) {
        toast.success(result.message || "Apartment deleted");
        setOpen(false);
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      } else {
        toast.error(result?.error || "Could not delete the apartment");
      }
    });
  };

  return (
    <Modal
      title="Delete apartment"
      description="The apartment is archived and hidden from lists. Its tenancy and payment history are kept."
      trigger={trigger}
      triggerVariant="danger"
      triggerClassName={triggerClassName}
      open={open}
      onOpenChange={setOpen}
      size="form"
      sheetOnMobile
      footer={({ close }) => (
        <>
          <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
          <Button type="button" variant="danger" loading={pending} onClick={handleDelete}>Delete</Button>
        </>
      )}
    >
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
        Are you sure you want to delete apartment {unitCode}?
      </p>
    </Modal>
  );
}
