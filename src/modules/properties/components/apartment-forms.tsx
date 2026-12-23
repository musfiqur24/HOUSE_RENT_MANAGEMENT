"use client";
import { Input, Label, NumberInput, Textarea } from "@/components/ui/primitives";
import { ApartmentChargesFields, type ChargeOption } from "@/modules/properties/components/apartment-charges-fields";

export function CreateApartmentForm({
  buildingId,
  floorId,
  chargeTypes,
  formId,
  action,
}: {
  buildingId: string;
  floorId: string;
  chargeTypes: ChargeOption[];
  formId: string;
  action: (formData: FormData) => void;
}) {
  return (
    <form id={formId} action={action} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="buildingId" value={buildingId} />
      <input type="hidden" name="floorId" value={floorId} />
      <div className="sm:col-span-2">
        <Label htmlFor="unitCode">Unit code</Label>
        <Input id="unitCode" name="unitCode" required placeholder="e.g. GV-G-A01" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-3">
        <div>
          <Label htmlFor="bedrooms">Bedrooms</Label>
          <NumberInput id="bedrooms" name="bedrooms" min="0" defaultValue={1} />
        </div>
        <div>
          <Label htmlFor="bathrooms">Bathrooms</Label>
          <NumberInput id="bathrooms" name="bathrooms" min="0" defaultValue={1} />
        </div>
        <div>
          <Label htmlFor="diningRooms">Dining room</Label>
          <NumberInput id="diningRooms" name="diningRooms" min="0" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="drawingRooms">Drawing room</Label>
          <NumberInput id="drawingRooms" name="drawingRooms" min="0" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="barandas">Baranda</Label>
          <NumberInput id="barandas" name="barandas" min="0" defaultValue={0} />
        </div>
        <div>
          <Label htmlFor="kitchens">Kitchen</Label>
          <NumberInput id="kitchens" name="kitchens" min="0" defaultValue={0} />
        </div>
      </div>
      <ApartmentChargesFields chargeTypes={chargeTypes} />
      <div className="sm:col-span-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea id="notes" name="notes" rows={2} />
      </div>
    </form>
  );
}
