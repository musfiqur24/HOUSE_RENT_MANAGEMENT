"use client";

import { useActionState, useMemo, useState } from "react";
import { Button, Input, Label, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";
import { registerSmsWebhooksAction, sendTestSmsAction, updateSmsSettingsAction } from "@/modules/sms/actions";
import { countSmsParts, renderTemplate } from "@/modules/sms/template";

const SAMPLE = {
  tenantName: "Rahim Uddin",
  amount: "BDT 12,500.00",
  month: "December 2026",
  unit: "A-301",
  receiptNo: "RCP-000123",
  invoiceLink: "https://example.com/i/abc123",
  orgName: "Home Rental",
};

export function SmsSettingsCard({
  enabled,
  template,
  offlineWarningHours,
  warning,
  orgName,
}: {
  enabled: boolean;
  template: string;
  offlineWarningHours: number;
  warning: string | null;
  orgName: string;
}) {
  const [templateValue, setTemplateValue] = useState(template);
  const [saveState, saveAction, saving] = useActionState(updateSmsSettingsAction, null);
  const [testState, testAction, testing] = useActionState(sendTestSmsAction, null);
  const [hookState, hookAction, hooking] = useActionState(registerSmsWebhooksAction, null);

  const preview = useMemo(() => renderTemplate(templateValue, { ...SAMPLE, orgName }), [templateValue, orgName]);
  const templateCount = useMemo(() => countSmsParts(templateValue), [templateValue]);
  const previewCount = useMemo(() => countSmsParts(preview), [preview]);

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">One-way &quot;payment received&quot; message sent from your Android gateway SIM.</p>

      {warning && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">⚠ {warning}</p>
      )}

        <form action={saveAction} className="space-y-4">
          <label className="flex items-center gap-3 text-sm font-medium text-slate-700">
            <input type="checkbox" name="enabled" defaultChecked={enabled} className="h-4 w-4 rounded border-slate-300" />
            Send SMS when a payment is confirmed
          </label>
          <div>
            <Label htmlFor="smsTemplate">Message template</Label>
            <Textarea
              id="smsTemplate"
              name="template"
              rows={3}
              value={templateValue}
              onChange={(event) => setTemplateValue(event.target.value)}
              required
            />
            <p className="mt-1 text-xs text-slate-500">
              {templateCount.encoding} · {templateCount.length} chars · {templateCount.parts} part(s) · {templateCount.perPart} per part
              (English 160 / Bangla 70)
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Placeholders: {"{{tenantName}}"} {"{{amount}}"} {"{{month}}"} {"{{unit}}"} {"{{receiptNo}}"} {"{{invoiceLink}}"} {"{{orgName}}"}
            </p>
          </div>
          <div className="max-w-xs">
            <Label htmlFor="offlineWarningHours">Warn after no successful SMS for (hours)</Label>
            <Input id="offlineWarningHours" name="offlineWarningHours" type="number" min={1} max={720} defaultValue={offlineWarningHours} />
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Preview</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-800">{preview}</p>
            <p className="mt-1 text-xs text-slate-500">{previewCount.encoding} · {previewCount.length} chars · {previewCount.parts} part(s)</p>
          </div>
          <FormActions className="justify-between">
            <div className="min-w-0">
              {saveState && !saveState.ok && <p className="text-sm text-red-600">{saveState.error}</p>}
              {saveState?.ok && <p className="text-sm text-green-700">{saveState.message}</p>}
            </div>
            <Button type="submit" loading={saving}>Save SMS settings</Button>
          </FormActions>
        </form>

        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-800">Send test SMS</h3>
          <form action={testAction} className="mt-2 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <Label htmlFor="testPhone">Phone</Label>
              <Input id="testPhone" name="phone" placeholder="01712345678" required />
            </div>
            <div>
              <Label htmlFor="testBody">Custom text (optional)</Label>
              <Input id="testBody" name="body" placeholder="Uses a default test message" />
            </div>
            <Button type="submit" variant="secondary" disabled={testing}>{testing ? "Sending..." : "Send test SMS"}</Button>
          </form>
          {testState && !testState.ok && <p className="mt-2 text-sm text-red-600">{testState.error}</p>}
          {testState?.ok && <p className="mt-2 text-sm text-green-700">{testState.message}</p>}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-800">Webhooks</h3>
          <p className="mt-1 text-xs text-slate-500">
            Registers sms:sent / sms:delivered / sms:failed / sms:cancelled to {"/api/webhooks/sms"} on the gateway.
          </p>
          <form action={hookAction} className="mt-2">
            <Button type="submit" variant="secondary" disabled={hooking}>{hooking ? "Registering..." : "Register webhooks"}</Button>
          </form>
          {hookState && !hookState.ok && <p className="mt-2 text-sm text-red-600">{hookState.error}</p>}
          {hookState?.ok && <p className="mt-2 text-sm text-green-700">{hookState.message}</p>}
        </div>
    </div>
  );
}
