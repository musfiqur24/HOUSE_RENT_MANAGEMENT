"use client";

import { useActionState, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { createApartmentAction } from "@/modules/properties/actions";
import { CreateApartmentForm } from "@/modules/properties/components/apartment-forms";
import type { ChargeOption } from "@/modules/properties/components/apartment-charges-fields";

/** Add-apartment modal; on success it closes with a toast. */
export function AddApartmentDialog({
  buildingId,
  floorId,
  floorLabel,
  chargeTypes,
  trigger,
}: {
  buildingId: string;
  floorId: string;
  floorLabel: string;
  chargeTypes: ChargeOption[];
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const formId = `add-apartment-${floorId}`;

  const [, formAction, pending] = useActionState(async (_prev: unknown, formData: FormData) => {
    const result = await createApartmentAction(_prev, formData);
    if (result?.ok) {
      setOpen(false);
      toast.success(result.message || "Apartment created");
    } else if (result) {
      toast.error(result.error || "Could not create the apartment");
    }
    return result;
  }, null);

  return (
    <Modal
      title={`Add apartment · ${floorLabel}`}
      description="Add a unit to this floor."
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
      size="lg"
      triggerVariant="secondary"
      triggerClassName="min-h-9 px-3 py-1.5 text-xs"
      footer={({ close }) => (
        <>
          <Button type="button" variant="secondary" onClick={close} className="min-h-9 px-3 py-1.5">Cancel</Button>
          <Button type="submit" form={formId} loading={pending} className="min-h-9 px-3 py-1.5">Add apartment</Button>
        </>
      )}
    >
      <CreateApartmentForm buildingId={buildingId} floorId={floorId} chargeTypes={chargeTypes} formId={formId} action={formAction} />
    </Modal>
  );
}
