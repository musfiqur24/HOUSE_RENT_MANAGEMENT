"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { submitPaymentClaimAction } from "@/modules/payments/actions";
import { Button, Input, Label, NumberInput, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { useActionToast } from "@/components/ui/toast";

export function SubmitClaimForm() {
  const t = useTranslations("payments.claimForm");
  const methods = useTranslations("methods");
  const [state, action, pending] = useActionState(submitPaymentClaimAction, null as any);
  useActionToast(state);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="amount">{t("amount")}</Label>
          <NumberInput id="amount" name="amount" step="0.01" min="0.01" required placeholder="0.00" />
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
        <Input id="transactionId" name="transactionId" placeholder={t("transactionPlaceholder")} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="paidAt">{t("paidDate")}</Label>
          <Input id="paidAt" name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
        <div>
          <Label htmlFor="proof">{t("proof")}</Label>
          <Input id="proof" name="proof" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" />
        </div>
      </div>
      </div>
      <div>
        <Label htmlFor="note">{t("note")}</Label>
        <Textarea id="note" name="note" rows={2} />
      </div>
      
      
      <FormActions>
        <Button type="submit" loading={pending}>{t("submit")}</Button>
      </FormActions>
    </form>
  );
}
