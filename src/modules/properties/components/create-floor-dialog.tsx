"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { CreateFloorForm } from "@/modules/properties/components/create-floor-form";

/** Add-floor modal: closes itself on success (the toast reports the result). */
export function CreateFloorDialog({ buildingId, trigger }: { buildingId: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Modal
      title="Add floor"
      description="Floors group the apartments in this building."
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
      sheetOnMobile
    >
      <CreateFloorForm buildingId={buildingId} onSuccess={() => setOpen(false)} />
    </Modal>
  );
}
