"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { CreateBuildingForm } from "@/modules/properties/components/create-building-form";

/** Add-building modal: closes itself on success (the toast reports the result). */
export function CreateBuildingDialog({
  admins,
  trigger,
}: {
  admins?: { id: string; name: string; phone: string }[];
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Modal
      title="Add building"
      description="Create a new property in your workspace."
      trigger={trigger}
      open={open}
      onOpenChange={setOpen}
      size="form"
      sheetOnMobile
    >
      <CreateBuildingForm admins={admins} onSuccess={() => setOpen(false)} />
    </Modal>
  );
}
