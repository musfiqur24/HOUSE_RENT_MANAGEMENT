"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { Button, Input, Label, Select } from "@/components/ui/primitives";
import { formatMoneyLocalized } from "@/lib/format";
import { useLocale } from "next-intl";
import { endTenancyAction, updateChargesAction, updateLeaseAction } from "@/modules/tenancies/actions";

type ChargeOption = { key: string; name: string; kind: "FIXED" | "VARIABLE"; defaultAmount: number };
type CurrentCharge = { key?: string; name: string; amount: number; type: string };

const EDIT_TRIGGER = "min-h-9 px-3 py-1.5 text-xs";

/** Schedules a rent increase/decrease with a live preview. */
export function UpdateRentDialog({ tenancyId, currentRentMinor, trigger = "Update rent", triggerClassName, triggerLabel }: { tenancyId: string; currentRentMinor: number; trigger?: React.ReactNode; triggerClassName?: string; triggerLabel?: string }) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateLeaseAction, null as any);
  const [mode, setMode] = useState<"FIXED" | "PERCENT">("FIXED");
  const [value, setValue] = useState("");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [note, setNote] = useState("");
  const toast = useToast();
  const handledState = useRef<any>(null);
  const formId = `rent-form-${tenancyId}`;
  const current = currentRentMinor / 100;
  const delta = mode === "PERCENT" ? (current * Number(value || 0)) / 100 : Number(value || 0);
  const preview = Math.max(0, current + delta);
  const dirty = value !== "" || month !== new Date().toISOString().slice(0, 7) || note !== "";

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (state?.ok) {
      setOpen(false);
      setValue("");
      setNote("");
      toast.success(state.message || "Rent updated");
    } else if (state) {
      toast.error(state.error || "Could not update the rent");
    }
  }, [state]);

  return (
    <>
      <Modal
        title="Update rent"
        description="Schedule a new rent amount from an effective month."
        trigger={trigger}
        triggerVariant="secondary"
        triggerClassName={triggerClassName || EDIT_TRIGGER}
        triggerLabel={triggerLabel}
        size="form"
        sheetOnMobile
        open={open}
        onOpenChange={setOpen}
        dirty={dirty}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form={formId} loading={pending} disabled={!value || pending}>Save</Button>
          </>
        )}
      >
        <form id={formId} action={action} className="space-y-3">
          <input type="hidden" name="tenancyId" value={tenancyId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${formId}-mode`}>Change type</Label>
              <Select id={`${formId}-mode`} name="mode" value={mode} onChange={(event) => setMode(event.target.value === "PERCENT" ? "PERCENT" : "FIXED")}>
                <option value="FIXED">Fixed amount (BDT)</option>
                <option value="PERCENT">Percentage (%)</option>
              </Select>
            </div>
            <div>
              <Label htmlFor={`${formId}-value`}>{mode === "PERCENT" ? "Percent (+ increase / − decrease)" : "Amount (+ increase / − decrease)"}</Label>
              <Input id={`${formId}-value`} name="value" type="number" step="0.01" required value={value} onChange={(event) => setValue(event.target.value)} placeholder={mode === "PERCENT" ? "e.g. 5 or -5" : "e.g. 500 or -500"} />
            </div>
            <div>
              <Label htmlFor={`${formId}-month`}>Effective month</Label>
              <Input id={`${formId}-month`} name="effectiveMonth" type="month" required value={month} onChange={(event) => setMonth(event.target.value)} />
            </div>
            <div>
              <Label htmlFor={`${formId}-note`}>Reason (optional)</Label>
              <Input id={`${formId}-note`} name="note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. annual review" />
            </div>
          </div>
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
            Current rent: {formatMoneyLocalized(currentRentMinor, locale)} → New rent: {formatMoneyLocalized(Math.round(preview * 100), locale)}
          </p>
          {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
        </form>
      </Modal>
    </>
  );
}

/** Schedules a recurring-charge change from a month. */
export function EditChargesDialog({
  tenancyId,
  chargeTypes,
  currentCharges,
  trigger = "Edit charges",
  triggerClassName,
  triggerLabel,
}: {
  tenancyId: string;
  chargeTypes: ChargeOption[];
  currentCharges: CurrentCharge[];
  trigger?: React.ReactNode;
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateChargesAction, null as any);
  const optional = chargeTypes.filter((charge) => charge.key !== "HOUSE_RENT");
  const currentByKey = new Map(currentCharges.map((charge) => [charge.key || charge.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_"), charge]));
  const initialSelected = Object.fromEntries(optional.map((charge) => [charge.key, currentByKey.has(charge.key)]));
  const initialAmounts = Object.fromEntries(optional.map((charge) => [charge.key, ((currentByKey.get(charge.key)?.amount ?? charge.defaultAmount) / 100).toFixed(2)]));
  const [selected, setSelected] = useState<Record<string, boolean>>(initialSelected);
  const [amounts, setAmounts] = useState<Record<string, string>>(initialAmounts);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [note, setNote] = useState("");
  const toast = useToast();
  const handledState = useRef<any>(null);
  const formId = `charges-form-${tenancyId}`;
  const total = optional.reduce((sum, charge) => sum + (selected[charge.key] ? Number(amounts[charge.key] || 0) : 0), 0);
  const dirty =
    month !== new Date().toISOString().slice(0, 7) ||
    note !== "" ||
    optional.some((charge) => selected[charge.key] !== initialSelected[charge.key] || amounts[charge.key] !== initialAmounts[charge.key]);

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (state?.ok) {
      setOpen(false);
      setNote("");
      toast.success(state.message || "Charges scheduled");
    } else if (state) {
      toast.error(state.error || "Could not update the charges");
    }
  }, [state]);

  return (
    <>
      <Modal
        title="Edit charges"
        description="Change recurring charges; choose the month the change takes effect."
        trigger={trigger}
        triggerVariant="secondary"
        triggerClassName={triggerClassName || EDIT_TRIGGER}
        triggerLabel={triggerLabel}
        size="form"
        sheetOnMobile
        open={open}
        onOpenChange={setOpen}
        dirty={dirty}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form={formId} loading={pending} disabled={!dirty || pending}>Save</Button>
          </>
        )}
      >
        <form id={formId} action={action} className="space-y-3">
          <input type="hidden" name="tenancyId" value={tenancyId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${formId}-month`}>Effective month</Label>
              <Input id={`${formId}-month`} name="effectiveMonth" type="month" required value={month} onChange={(event) => setMonth(event.target.value)} />
            </div>
            <div>
              <Label htmlFor={`${formId}-note`}>Reason (optional)</Label>
              <Input id={`${formId}-note`} name="note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. new service charge" />
            </div>
          </div>
          <div className="space-y-2 rounded-xl border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Charges (House Rent is billed separately)</p>
              <p className="text-sm font-semibold text-brand-800">Total: {formatMoneyLocalized(Math.round(total * 100), locale)}</p>
            </div>
            {optional.map((charge) => (
              <div key={charge.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-line/70 px-3 py-2">
                <input
                  type="checkbox"
                  name="chargeKey"
                  value={charge.key}
                  checked={!!selected[charge.key]}
                  onChange={(event) => setSelected((current) => ({ ...current, [charge.key]: event.target.checked }))}
                  className="h-4 w-4 accent-brand-600"
                  aria-label={charge.name}
                />
                <span className="flex-1 text-sm font-medium">{charge.name}</span>
                <input type="hidden" name={`chargeName_${charge.key}`} value={charge.name} />
                <input type="hidden" name={`chargeKind_${charge.key}`} value={charge.kind} />
                <Input
                  name={`chargeAmount_${charge.key}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={amounts[charge.key] ?? "0.00"}
                  onChange={(event) => setAmounts((current) => ({ ...current, [charge.key]: event.target.value }))}
                  aria-label={`${charge.name} amount`}
                  className="w-28"
                />
              </div>
            ))}
            {optional.length === 0 && <p className="text-xs text-ink-muted">No optional charge types configured.</p>}
          </div>
          <p className="text-xs text-ink-muted">Invoices already issued for that month or later are never changed - pick a later month if needed.</p>
          {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
        </form>
      </Modal>
    </>
  );
}

/** Ends a tenancy (keeps all financial history). */
export function EndTenancyDialog({ tenancyId, trigger = "End tenancy", triggerClassName, triggerLabel }: { tenancyId: string; trigger?: React.ReactNode; triggerClassName?: string; triggerLabel?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(endTenancyAction, null as any);
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState("0");
  const [deductions, setDeductions] = useState("0");
  const toast = useToast();
  const handledState = useRef<any>(null);
  const formId = `end-tenancy-${tenancyId}`;
  const dirty = endDate !== new Date().toISOString().slice(0, 10) || reason !== "" || refund !== "0" || deductions !== "0";

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (state?.ok) {
      setOpen(false);
      toast.success(state.message || "Tenancy ended");
    } else if (state) {
      toast.error(state.error || "Could not end the tenancy");
    }
  }, [state]);

  return (
    <>
      <Modal
        title="End tenancy"
        description="This frees the apartment and revokes the tenant's portal access. Financial history is kept."
        trigger={trigger}
        triggerVariant="danger"
        triggerClassName={triggerClassName || EDIT_TRIGGER}
        triggerLabel={triggerLabel}
        size="form"
        sheetOnMobile
        open={open}
        onOpenChange={setOpen}
        dirty={dirty}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form={formId} variant="danger" loading={pending} disabled={!endDate || pending}>End tenancy</Button>
          </>
        )}
      >
        <form id={formId} action={action} className="space-y-3">
          <input type="hidden" name="tenancyId" value={tenancyId} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${formId}-date`}>Move-out date</Label>
              <Input id={`${formId}-date`} name="endDate" type="date" required value={endDate} onChange={(event) => setEndDate(event.target.value)} />
            </div>
            <div>
              <Label htmlFor={`${formId}-reason`}>Reason</Label>
              <Input id={`${formId}-reason`} name="endReason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Optional" />
            </div>
            <div>
              <Label htmlFor={`${formId}-refund`}>Deposit refund</Label>
              <Input id={`${formId}-refund`} name="depositRefund" type="number" min="0" step="0.01" value={refund} onChange={(event) => setRefund(event.target.value)} />
            </div>
            <div>
              <Label htmlFor={`${formId}-deductions`}>Deductions</Label>
              <Input id={`${formId}-deductions`} name="deductions" type="number" min="0" step="0.01" value={deductions} onChange={(event) => setDeductions(event.target.value)} />
            </div>
          </div>
          {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
        </form>
      </Modal>
    </>
  );
}
