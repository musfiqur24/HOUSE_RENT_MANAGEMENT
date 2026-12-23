"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { submitPaymentClaimAction } from "@/modules/payments/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";

export function SubmitClaimForm() {
  const t = useTranslations("payments.claimForm");
  const methods = useTranslations("methods");
  const [state, action, pending] = useActionState(submitPaymentClaimAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="amount">{t("amount")}</Label>
          <Input id="amount" name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" />
        </div>
        <div>
          <Label htmlFor="method">{t("method")}</Label>
          <Select id="method" name="method" defaultValue="MOBILE_WALLET">
            <option value="MOBILE_WALLET">{methods("MOBILE_WALLET")}</option>
            <option value="BANK">{methods("BANK")}</option>
            <option value="CASH">{methods("CASH")}</option>
            <option value="ONLINE">{methods("ONLINE")}</option>
          </Select>
        </div>
      </div>
      <div>
        <Label htmlFor="transactionId">{t("transactionId")}</Label>
        <Input id="transactionId" name="transactionId" required placeholder={t("transactionPlaceholder")} />
      </div>
      <div>
        <Label htmlFor="note">{t("note")}</Label>
        <Textarea id="note" name="note" rows={2} />
      </div>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <FormActions>
        <Button type="submit" loading={pending}>{t("submit")}</Button>
      </FormActions>
    </form>
  );
}
