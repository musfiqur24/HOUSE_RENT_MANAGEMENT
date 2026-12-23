"use client";

import { useActionState, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button, Label, NumberInput } from "@/components/ui/primitives";
import { updateApartmentAction } from "@/modules/properties/actions";
import { ApartmentChargesFields, type ChargeOption, type ChargeValue } from "@/modules/properties/components/apartment-charges-fields";

type ApartmentValues = {
  id: string;
  unitCode: string;
  defaultRent: number;
  bedrooms: number;
  bathrooms: number;
  diningRooms: number;
  drawingRooms: number;
  barandas: number;
  kitchens: number;
  chargeTemplate: ChargeValue[];
};

/** Edit an apartment's rooms and recurring charges. Rent changes land in the audit log. */
export function ApartmentEditDialog({ apartment, chargeTypes, trigger }: { apartment: ApartmentValues; chargeTypes: ChargeOption[]; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const formId = `apartment-edit-${apartment.id}`;
  const [, action, pending] = useActionState(async (_prev: unknown, formData: FormData) => {
    const result: any = await updateApartmentAction(_prev, formData);
    if (result?.ok) {
      toast.success(result.message || "Apartment updated");
      setOpen(false);
    } else if (result) {
      toast.error(result.error || "Could not update the apartment");
    }
    return result;
  }, null);

  const hasHouseRent = apartment.chargeTemplate.some((charge) => charge.key === "HOUSE_RENT");
  const initialCharges = hasHouseRent
    ? apartment.chargeTemplate
    : [{ key: "HOUSE_RENT", name: "House Rent", type: "FIXED" as const, amount: apartment.defaultRent }, ...apartment.chargeTemplate];

  return (
    <Modal
      title={`Edit apartment · ${apartment.unitCode}`}
      description="Rent changes are recorded in the audit log."
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
      size="form"
      sheetOnMobile
      footer={({ close }) => (
        <>
          <Button type="button" variant="secondary" onClick={close} className="min-h-9 px-3 py-1.5">Cancel</Button>
          <Button type="submit" form={formId} loading={pending} className="min-h-9 px-3 py-1.5">Save</Button>
        </>
      )}
    >
      <form id={formId} action={action} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="apartmentId" value={apartment.id} />
        <div>
          <Label>Bedrooms</Label>
          <NumberInput name="bedrooms" min="0" defaultValue={apartment.bedrooms} />
        </div>
        <div>
          <Label>Bathrooms</Label>
          <NumberInput name="bathrooms" min="0" defaultValue={apartment.bathrooms} />
        </div>
        <div>
          <Label>Dining room</Label>
          <NumberInput name="diningRooms" min="0" defaultValue={apartment.diningRooms} />
        </div>
        <div>
          <Label>Drawing room</Label>
          <NumberInput name="drawingRooms" min="0" defaultValue={apartment.drawingRooms} />
        </div>
        <div>
          <Label>Baranda</Label>
          <NumberInput name="barandas" min="0" defaultValue={apartment.barandas} />
        </div>
        <div>
          <Label>Kitchen</Label>
          <NumberInput name="kitchens" min="0" defaultValue={apartment.kitchens} />
        </div>
        <ApartmentChargesFields chargeTypes={chargeTypes} initial={initialCharges} />
      </form>
    </Modal>
  );
}
