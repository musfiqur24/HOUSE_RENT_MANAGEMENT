"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button, Input, Label, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { DocumentUploadField } from "@/modules/tenancies/components/document-upload-field";
import { addMaintenanceReplyAction, createMaintenanceAction, updateMaintenanceStatusAction } from "../actions";

const STATUS_ORDER = ["PENDING", "APPROVED", "ONGOING", "COMPLETED"] as const;

function CreateMaintenanceForm({ onSuccess }: { onSuccess: () => void }) {
  const t = useTranslations("maintenance");
  const toast = useToast();
  const router = useRouter();
  const [state, action, pending] = useActionState(createMaintenanceAction, null);
  const handledState = useRef<unknown>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || t("created"));
      onSuccess();
      router.refresh();
    } else {
      toast.error(state.error || "Could not submit the request");
    }
  }, [state, toast, t, onSuccess, router]);

  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="maintenance-title">{t("requestTitle")}</Label>
        <Input id="maintenance-title" name="title" required minLength={3} maxLength={120} />
      </div>
      <div>
        <Label htmlFor="maintenance-description">{t("description")}</Label>
        <Textarea id="maintenance-description" name="description" rows={4} required minLength={5} maxLength={2000} />
      </div>
      <DocumentUploadField id="maintenance-photos" name="photos" />
      
      <FormActions>
        <Button type="submit" loading={pending}>
          {t("newRequest")}
        </Button>
      </FormActions>
    </form>
  );
}

/** "New request" button + modal for tenant maintenance requests. */
export function NewMaintenanceRequest() {
  const t = useTranslations("maintenance");
  const [open, setOpen] = useState(false);
  return (
    <Modal
      title={t("newRequest")}
      description={t("subtitle")}
      trigger={t("newRequest")}
      open={open}
      onOpenChange={setOpen}
      size="lg"
      sheetOnMobile
    >
      <CreateMaintenanceForm onSuccess={() => setOpen(false)} />
    </Modal>
  );
}

export function MaintenanceReplyForm({ requestId }: { requestId: string }) {
  const t = useTranslations("maintenance");
  const toast = useToast();
  const router = useRouter();
  const [state, action, pending] = useActionState(addMaintenanceReplyAction, null);
  const handledState = useRef<unknown>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || t("replySent"));
      formRef.current?.reset();
      router.refresh();
    } else {
      toast.error(state.error || "Could not send the reply");
    }
  }, [state, toast, t, router]);

  return (
    <form ref={formRef} action={action} className="space-y-2">
      <input type="hidden" name="requestId" value={requestId} />
      <Textarea name="body" required rows={3} placeholder={t("replyPlaceholder")} aria-label={t("replyPlaceholder")} />
      
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          {t("reply")}
        </Button>
      </div>
    </form>
  );
}

export function MaintenanceStatusForm({ requestId, status }: { requestId: string; status: string }) {
  const t = useTranslations("maintenance");
  const toast = useToast();
  const router = useRouter();
  const [state, action, pending] = useActionState(updateMaintenanceStatusAction, null);
  const handledState = useRef<unknown>(null);
  const next = STATUS_ORDER[STATUS_ORDER.indexOf(status as (typeof STATUS_ORDER)[number]) + 1];
  const labelKey = next === "APPROVED" ? "approveAction" : next === "ONGOING" ? "startOngoing" : "completeAction";

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (!state) return;
    if (state.ok) {
      toast.success(state.message || t("statusUpdated"));
      router.refresh();
    } else {
      toast.error(state.error || "Could not update the status");
    }
  }, [state, toast, t, router]);

  if (!next) return null;

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="status" value={next} />
      <Button type="submit" variant={next === "COMPLETED" ? "primary" : "secondary"} loading={pending}>
        {t(labelKey)}
      </Button>
      
    </form>
  );
}
