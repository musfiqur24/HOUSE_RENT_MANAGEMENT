"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Modal, useModalClose } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button, Input, Label, NumberInput } from "@/components/ui/primitives";
import { archiveFloorAction, updateFloorAction } from "@/modules/properties/actions";
import { Pencil, Trash2 } from "lucide-react";

/** Edit / delete (archive) for one floor. */
export function FloorRowActions({ floor }: { floor: { id: string; buildingId: string; label: string; order: number; capacity: number } }) {
  const [editState, editAction, editPending] = useActionState(updateFloorAction, null as any);
  const [label, setLabel] = useState(floor.label);
  const [order, setOrder] = useState(String(floor.order ?? 0));
  const [capacity, setCapacity] = useState(String(floor.capacity ?? 0));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePending, startDelete] = useTransition();
  const toast = useToast();
  const closeModal = useModalClose();
  const router = useRouter();
  const handledState = useRef<any>(null);
  const formId = `floor-edit-${floor.id}`;

  const dirty = label !== floor.label || order !== String(floor.order ?? 0) || capacity !== String(floor.capacity ?? 0);

  useEffect(() => {
    if (editState === handledState.current) return;
    handledState.current = editState;
    if (!editState) return;
    if (editState.ok) {
      toast.success(editState.message || "Saved");
      closeModal?.();
      router.refresh();
    } else {
      toast.error(editState.error || "Could not save the floor");
    }
  }, [editState, toast, router, closeModal]);

  const handleDelete = () => {
    const formData = new FormData();
    formData.set("floorId", floor.id);
    formData.set("buildingId", floor.buildingId);
    startDelete(async () => {
      const result: any = await archiveFloorAction(null, formData);
      if (result?.ok) {
        setDeleteOpen(false);
        toast.success(result.message || "Floor deleted");
        router.refresh();
      } else {
        toast.error(result?.error || "Could not delete the floor");
      }
    });
  };

  return (
    <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      <Modal
        title="Edit floor"
        trigger={<Pencil className="h-3.5 w-3.5" />}
        triggerLabel="Edit floor"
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
          <input type="hidden" name="buildingId" value={floor.buildingId} />
          <input type="hidden" name="floorId" value={floor.id} />
          <div>
            <Label>Floor label</Label>
            <Input name="label" value={label} onChange={(event) => setLabel(event.target.value)} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>Order</Label>
              <NumberInput name="order" value={order} onChange={(event) => setOrder(event.target.value)} />
            </div>
            <div>
              <Label>Maximum apartments</Label>
              <NumberInput name="apartmentCount" min={0} max={500} value={capacity} onChange={(event) => setCapacity(event.target.value)} />
            </div>
          </div>
          <p className="text-xs text-ink-muted">Maximum apartments the floor may hold (0 = no limit). It cannot go below the current count.</p>
        </form>
      </Modal>

      <Modal
        title="Delete floor"
        description="The floor is archived and hidden from lists. Its apartments and tenancies are kept."
        trigger={<Trash2 className="h-3.5 w-3.5" />}
        triggerLabel="Delete floor"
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
        <p className="text-sm text-ink-muted">Are you sure you want to delete this floor?</p>
      </Modal>
    </div>
  );
}
