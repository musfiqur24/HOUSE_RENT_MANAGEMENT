"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { recordManualPaymentAction } from "@/modules/payments/actions";
import { Button, Input, Label, Select } from "@/components/ui/primitives";

export function RecordPaymentForm({ tenancies }: { tenancies: { id: string; label: string }[] }) {
  const t = useTranslations("payments.recordForm");
  const methods = useTranslations("methods");
  const [state, action, pending] = useActionState(recordManualPaymentAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div>
        <Label htmlFor="tenancyId">{t("tenancy")}</Label>
        <Select id="tenancyId" name="tenancyId" required defaultValue="">
          <option value="" disabled>{t("selectTenancy")}</option>
          {tenancies.map((tenancy) => <option key={tenancy.id} value={tenancy.id}>{tenancy.label}</option>)}
        </Select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="amount">{t("amount")}</Label>
          <Input id="amount" name="amount" type="number" step="0.01" min="0.01" required />
        </div>
        <div>
          <Label htmlFor="method">{t("method")}</Label>
          <Select id="method" name="method" defaultValue="CASH">
            <option value="CASH">{methods("CASH")}</option>
            <option value="BANK">{methods("BANK")}</option>
            <option value="MOBILE_WALLET">{methods("MOBILE_WALLET")}</option>
            <option value="ONLINE">{methods("ONLINE")}</option>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="reference">{t("reference")}</Label>
        <Input id="reference" name="reference" placeholder={t("referencePlaceholder")} />
      </div>
      <div>
        <Label htmlFor="paidAt">{t("paymentDate")}</Label>
        <Input id="paidAt" name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{t("success", { receipt: state.data.receiptNo || "" })}</p>}
      <Button type="submit" disabled={pending}>{pending ? t("saving") : t("submit")}</Button>
    </form>
  );
}
