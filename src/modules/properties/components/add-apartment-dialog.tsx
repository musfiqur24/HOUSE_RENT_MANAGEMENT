"use client";

import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { createApartmentAction } from "@/modules/properties/actions";
import { CreateApartmentForm } from "@/modules/properties/components/apartment-forms";
import type { ChargeOption } from "@/modules/properties/components/apartment-charges-fields";

type Credentials = { accessId: string; accessPassword: string };

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be blocked; the value stays visible for manual copy.
    }
  };
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-line bg-slate-50 px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs text-ink-muted">{label}</p>
        <p className="truncate font-mono text-sm font-medium">{value}</p>
      </div>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800">
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Add-apartment modal; on success it closes and shows the new portal credentials. */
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
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const toast = useToast();
  const formId = `add-apartment-${floorId}`;

  const [, formAction, pending] = useActionState(async (_prev: unknown, formData: FormData) => {
    const result: any = await createApartmentAction(_prev, formData);
    if (result?.ok) {
      setOpen(false);
      setCredentials(result.data);
    } else if (result) {
      toast.error(result.error || "Could not create the apartment");
    }
    return result;
  }, null);

  return (
    <>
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

      <Modal
        title="Apartment created"
        description="These credentials sign in to the tenant portal."
        open={credentials !== null}
        onOpenChange={(value) => {
          if (!value) setCredentials(null);
        }}
        size="form"
        sheetOnMobile
      >
        {credentials && (
          <div className="space-y-3">
            <CopyRow label="Login ID (fixed)" value={credentials.accessId} />
            <CopyRow label="Password" value={credentials.accessPassword} />
            <p className="text-xs text-ink-muted">Share these with the tenant. The password stays visible to admins on the apartment page.</p>
          </div>
        )}
      </Modal>
    </>
  );
}
