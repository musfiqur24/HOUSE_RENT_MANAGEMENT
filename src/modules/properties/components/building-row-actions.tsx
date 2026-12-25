"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Modal, useModalClose } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button, Input, Label, Textarea } from "@/components/ui/primitives";
import { archiveBuildingAction, updateBuildingAction } from "@/modules/properties/actions";
import { Pencil, Trash2 } from "lucide-react";

/** Edit / delete (archive) for one building. */
export function BuildingRowActions({ building }: { building: { id: string; name: string; address?: string; notes?: string } }) {
  const [editState, editAction, editPending] = useActionState(updateBuildingAction, null as any);
  const [name, setName] = useState(building.name);
  const [address, setAddress] = useState(building.address || "");
  const [notes, setNotes] = useState(building.notes || "");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePending, startDelete] = useTransition();
  const toast = useToast();
  const closeModal = useModalClose();
  const handledState = useRef<any>(null);
  const formId = `building-edit-${building.id}`;

  const dirty = name !== building.name || address !== (building.address || "") || notes !== (building.notes || "");

  useEffect(() => {
    if (editState === handledState.current) return;
    handledState.current = editState;
    if (!editState) return;
    if (editState.ok) {
      toast.success(editState.message || "Saved");
      closeModal?.();
    } else toast.error(editState.error || "Could not save the building");
  }, [editState, toast, closeModal]);

  const handleDelete = () => {
    const formData = new FormData();
    formData.set("buildingId", building.id);
    startDelete(async () => {
      const result: any = await archiveBuildingAction(null, formData);
      if (result?.ok) {
        setDeleteOpen(false);
        toast.success(result.message || "Building deleted");
      } else {
        toast.error(result?.error || "Could not delete the building");
      }
    });
  };

  return (
    <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      <Modal
        title="Edit building"
        trigger={<Pencil className="h-3.5 w-3.5" />}
        triggerLabel="Edit building"
        triggerVariant="secondary"
        triggerClassName="h-8 min-h-8 w-8 px-0 py-0"
        size="form"
        sheetOnMobile
        dirty={dirty}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form={formId} loading={editPending} disabled={!dirty || editPending}>Save</Button>
          </>
        )}
      >
        <form id={formId} action={editAction} className="space-y-3">
          <input type="hidden" name="buildingId" value={building.id} />
          <div>
            <Label>Name</Label>
            <Input name="name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div>
            <Label>Address</Label>
            <Input name="address" value={address} onChange={(event) => setAddress(event.target.value)} />
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea name="notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
        </form>
      </Modal>

      <Modal
        title="Delete building"
        description="The building is archived and hidden from lists. Existing apartments, tenancies and payments are kept."
        trigger={<Trash2 className="h-3.5 w-3.5" />}
        triggerLabel="Delete building"
        triggerVariant="danger"
        triggerClassName="h-8 min-h-8 w-8 px-0 py-0"
        size="form"
        sheetOnMobile
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="button" variant="danger" loading={deletePending} onClick={handleDelete}>Delete</Button>
          </>
        )}
      >
        <p className="text-sm text-ink-muted">Are you sure you want to delete this building?</p>
      </Modal>
    </div>
  );
}
