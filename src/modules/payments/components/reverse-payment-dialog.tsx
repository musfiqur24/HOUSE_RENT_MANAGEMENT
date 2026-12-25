"use client";

import { useActionState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button, Input, Label } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { useActionToast } from "@/components/ui/toast";
import { reversePaymentAction } from "@/modules/payments/actions";
import { Trash2 } from "lucide-react";

/** Confirmation dialog for reversing a payment - asks for the reason, never deletes anything. */
export function ReversePaymentDialog({ paymentId, receiptNo }: { paymentId: string; receiptNo?: string }) {
  const [state, action, pending] = useActionState(reversePaymentAction, null as any);
  useActionToast(state);
  return (
    <Modal
      title="Reverse payment"
      description={`${receiptNo || paymentId.slice(-6)} will be reversed with ledger entries. Nothing is deleted.`}
      triggerVariant="plain"
      triggerLabel="Reverse payment"
      triggerClassName="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
      trigger={<Trash2 className="h-3.5 w-3.5" />}
    >
      <form action={action} className="space-y-3">
        <input type="hidden" name="paymentId" value={paymentId} />
        <div>
          <Label htmlFor={`reason-${paymentId}`}>Reason for reversal</Label>
          <Input id={`reason-${paymentId}`} name="reason" required placeholder="e.g. wrong amount, duplicate entry" />
        </div>
        
        
        <FormActions>
          <Button type="submit" variant="danger" loading={pending}>Reverse payment</Button>
        </FormActions>
      </form>
    </Modal>
  );
}
