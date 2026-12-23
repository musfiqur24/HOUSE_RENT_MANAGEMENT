"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Droplet, Flame, Home, Lock, Pencil, Plug, Plus, Receipt, Wrench } from "lucide-react";
import { AppCard } from "@/components/ui/app-card";
import { Modal } from "@/components/ui/modal";
import { AmountInput, Badge, Button, Input, Label, Select } from "@/components/ui/primitives";
import { saveChargeTypeAction, toggleChargeTypeAction } from "@/modules/settings/actions";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export type ChargeTypeRow = { key: string; name: string; kind: "FIXED" | "VARIABLE"; enabled: boolean; required: boolean; defaultAmount: number };

const ICONS: Array<[RegExp, React.ComponentType<{ className?: string }>]> = [
  [/rent|house/i, Home],
  [/gas/i, Flame],
  [/water/i, Droplet],
  [/util|electric/i, Plug],
  [/service|maintenance|wrench/i, Wrench],
];

const TINTS = [
  "bg-brand-100 text-brand-800",
  "bg-amber-100 text-amber-800",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-teal-100 text-teal-800",
  "bg-rose-100 text-rose-800",
];

function iconFor(charge: ChargeTypeRow) {
  return ICONS.find(([pattern]) => pattern.test(`${charge.key} ${charge.name}`))?.[1] || Receipt;
}

function tintFor(charge: ChargeTypeRow, index: number) {
  return TINTS[index % TINTS.length];
}

function ChargeIcon({ charge, index }: { charge: ChargeTypeRow; index: number }) {
  const Icon = iconFor(charge);
  return (
    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", tintFor(charge, index))}>
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

/** Toggle switch. Turning a charge off asks for confirmation first. */
function ChargeToggle({ charge }: { charge: ChargeTypeRow }) {
  const [state, action, pending] = useActionState(toggleChargeTypeAction, null as any);
  const toast = useToast();
  const handledToggle = useRef<any>(null);

  useEffect(() => {
    if (state === handledToggle.current) return;
    handledToggle.current = state;
    if (!state) return;
    if (state.ok) toast.success(state.message || "Updated");
    else toast.error(state.error || "Could not update the charge");
  }, [state, toast]);
  const [confirming, setConfirming] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const nextEnabled = !charge.enabled;

  const submit = () => formRef.current?.requestSubmit();

  return (
    <>
      <div className="flex items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={charge.enabled}
          aria-label={`${charge.name} ${charge.enabled ? "enabled" : "disabled"}`}
          disabled={charge.required || pending}
          onClick={() => (charge.enabled ? setConfirming(true) : submit())}
          className={cn(
            "relative h-5 w-9 shrink-0 rounded-full transition disabled:opacity-60",
            charge.enabled ? "bg-brand-600" : "bg-slate-300"
          )}
        >
          <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all", charge.enabled ? "left-[18px]" : "left-0.5")} />
        </button>
        {charge.required && <Lock className="h-3.5 w-3.5 text-amber-700" aria-label="Locked" />}
      </div>
      <form ref={formRef} action={action} className="hidden">
        <input type="hidden" name="key" value={charge.key} />
        <input type="hidden" name="enabled" value={String(nextEnabled)} />
      </form>
      {state && !state.ok && <p className="text-xs text-red-600">{state.error}</p>}
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-t-2xl border border-line bg-surface p-5 shadow-xl sm:rounded-2xl">
            <h3 className="text-base font-semibold">Turn off {charge.name}?</h3>
            <p className="mt-1 text-sm text-ink-muted">
              Existing tenant assignments and past bills won&apos;t change. New assignments simply won&apos;t offer this charge.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>Cancel</Button>
              <Button
                type="button"
                variant="danger"
                loading={pending}
                onClick={() => {
                  setConfirming(false);
                  submit();
                }}
              >
                Turn off
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Add/edit dialog: shared Modal, validated fields, dirty guard and a success toast. */
function ChargeDialog({ charge, trigger }: { charge?: ChargeTypeRow; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveChargeTypeAction, null as any);
  const [name, setName] = useState(charge?.name || "");
  const [kind, setKind] = useState<"FIXED" | "VARIABLE">(charge?.kind || "FIXED");
  const initialAmount = charge && charge.defaultAmount > 0 ? (charge.defaultAmount / 100).toFixed(2) : "";
  const [amount, setAmount] = useState(initialAmount);
  const toast = useToast();
  const handledState = useRef<any>(null);
  const formId = `charge-form-${charge?.key || "new"}`;

  const dirty = name !== (charge?.name || "") || kind !== (charge?.kind || "FIXED") || amount !== initialAmount;
  const nameError = name.trim() ? undefined : "Name is required";
  const canSave = dirty && !nameError && !pending;

  useEffect(() => {
    if (state === handledState.current) return;
    handledState.current = state;
    if (state?.ok) {
      setOpen(false);
      toast.success(state.message || "Saved");
    } else if (state) {
      toast.error(state.error || "Could not save the charge");
    }
  }, [state]);

  const reset = () => {
    setName(charge?.name || "");
    setKind(charge?.kind || "FIXED");
    setAmount(initialAmount);
  };

  return (
    <>
      <Modal
        trigger={trigger}
        triggerVariant="plain"
        triggerLabel={charge ? `Edit ${charge.name}` : "Add charge"}
        triggerClassName={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-lg border text-slate-700 transition hover:bg-slate-50",
          charge ? "border-slate-300 bg-surface" : "border-brand-600 bg-brand-600 text-white hover:bg-brand-700"
        )}
        open={open}
        onOpenChange={(value) => {
          if (value) reset();
          setOpen(value);
        }}
        title={charge ? "Edit charge" : "Add charge"}
        description="Applies to future assignments; existing ones keep their amounts."
        size="form"
        sheetOnMobile
        dirty={open && dirty}
        footer={({ close }) => (
          <>
            <Button type="button" variant="secondary" onClick={close}>Cancel</Button>
            <Button type="submit" form={formId} loading={pending} disabled={!canSave}>Save</Button>
          </>
        )}
      >
        <form id={formId} action={action} className="space-y-3">
          {charge && <input type="hidden" name="key" value={charge.key} />}
          <div>
            <Label htmlFor={`${formId}-name`}>Name</Label>
            <Input
              id={`${formId}-name`}
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              aria-invalid={Boolean(nameError)}
            />
            {nameError && <p className="mt-1 text-xs text-red-600">{nameError}</p>}
          </div>
          <div>
            <Label htmlFor={`${formId}-kind`}>Type</Label>
            <Select id={`${formId}-kind`} name="kind" value={kind} onChange={(event) => setKind(event.target.value === "VARIABLE" ? "VARIABLE" : "FIXED")}>
              <option value="FIXED">Fixed (same every month)</option>
              <option value="VARIABLE">Variable (entered each month)</option>
            </Select>
          </div>
          {kind === "FIXED" ? (
            <div>
              <Label htmlFor={`${formId}-amount`}>Default amount</Label>
              <AmountInput
                id={`${formId}-amount`}
                name="amount"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="No default"
              />
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-ink-muted">Amount is entered at billing.</p>
          )}
          {charge?.key === "HOUSE_RENT" && (
            <p className="text-xs text-amber-700">House Rent is required and can&apos;t be disabled.</p>
          )}
          {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
        </form>
      </Modal>

    </>
  );
}

function TypeBadge({ kind }: { kind: "FIXED" | "VARIABLE" }) {
  return <Badge tone={kind === "FIXED" ? "blue" : "amber"}>{kind === "FIXED" ? "Fixed" : "Variable"}</Badge>;
}

function Amount({ minor }: { minor: number }) {
  return <span className="tabular-nums">BDT {(minor / 100).toFixed(2)}</span>;
}

/** Settings editor for recurring charge types (House Rent is locked as required). */
export function ChargeTypesCard({ chargeTypes }: { chargeTypes: ChargeTypeRow[] }) {
  return (
    <AppCard
      icon={Receipt}
      title="Recurring charges"
      headerClassName="bg-[#E3F0EA]"
      action={<ChargeDialog trigger={<Plus className="h-4 w-4" />} />}
    >
      <p className="mb-3 text-sm text-ink-muted">Charge types offered when assigning a tenant. House Rent is required; the others can be turned off.</p>

      <div className="hidden overflow-hidden rounded-xl border border-card-border md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-ink-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Charge name</th>
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 text-right font-medium">Default amount</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-card-border/70">
            {chargeTypes.map((charge, index) => (
              <tr key={charge.key} className="h-14">
                <td className="px-3">
                  <span className="flex items-center gap-2">
                    <ChargeIcon charge={charge} index={index} />
                    <span className="font-medium">{charge.name}</span>
                    {charge.required && (
                      <Badge tone="amber"><Lock className="mr-1 h-3 w-3" />Required</Badge>
                    )}
                  </span>
                </td>
                <td className="px-3"><TypeBadge kind={charge.kind} /></td>
                <td className="px-3 text-right"><Amount minor={charge.defaultAmount} /></td>
                <td className="px-3"><ChargeToggle charge={charge} /></td>
                <td className="px-3 text-right">
                  <ChargeDialog charge={charge} trigger={<Pencil className="h-3.5 w-3.5" />} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 md:hidden">
        {chargeTypes.map((charge, index) => (
          <div key={charge.key} className="rounded-xl border border-card-border p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <ChargeIcon charge={charge} index={index} />
                <span className="truncate text-sm font-medium">{charge.name}</span>
              </span>
              <ChargeDialog charge={charge} trigger={<Pencil className="h-3.5 w-3.5" />} />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
              <span className="flex items-center gap-2">
                <TypeBadge kind={charge.kind} />
                {charge.required && <Badge tone="amber"><Lock className="mr-1 h-3 w-3" />Required</Badge>}
              </span>
              <span className="font-medium text-ink"><Amount minor={charge.defaultAmount} /></span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wide text-ink-muted">Status</span>
              <ChargeToggle charge={charge} />
            </div>
          </div>
        ))}
      </div>
    </AppCard>
  );
}
