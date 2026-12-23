"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { voidInvoiceAction } from "@/modules/billing/actions";
import { Pencil, Trash2 } from "lucide-react";

/** Edit (detail page) / delete (void) for one invoice. */
export function InvoiceRowActions({ invoiceId, status }: { invoiceId: string; status: string }) {
  const [state, action, pending] = useActionState(voidInvoiceAction, null as any);
  const canVoid = !["VOID", "PAID"].includes(status);
  return (
    <div className="flex items-center justify-end gap-2" onClick={(event) => event.stopPropagation()}>
      <Link
        href={`/admin/billing/${invoiceId}`}
        aria-label="Edit invoice"
        title="Edit invoice"
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 bg-surface text-slate-700 hover:bg-slate-50"
      >
        <Pencil className="h-3.5 w-3.5" />
      </Link>
      {canVoid && (
        <Modal
          title="Delete invoice"
          description="The invoice is voided, not erased. An issued invoice gets a balancing ledger entry."
          trigger={<Trash2 className="h-3.5 w-3.5" />}
          triggerLabel="Delete invoice"
          triggerVariant="danger"
          triggerClassName="h-8 min-h-8 w-8 px-0 py-0"
        >
          <form action={action} className="space-y-3">
            <input type="hidden" name="invoiceId" value={invoiceId} />
            {state && !state.ok && <p className="text-xs text-red-600">{state.error}</p>}
            {state?.ok && <p className="text-xs text-green-700">{state.message}</p>}
            <FormActions>
              <Button type="submit" variant="danger" loading={pending}>Void invoice</Button>
            </FormActions>
          </form>
        </Modal>
      )}
    </div>
  );
}
