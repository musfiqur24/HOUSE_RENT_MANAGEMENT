import { PageTitle, Card, CardContent, CardHeader, Badge } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/modal";
import { getSettings } from "@/modules/settings/service";
import { SettingsForm } from "@/modules/settings/components/settings-form";
import { getSmsHealthWarning, getSmsSettings } from "@/modules/sms/service";
import { SmsSettingsCard } from "@/modules/sms/components/sms-settings-card";
import { getCurrentUser } from "@/lib/current-user";
import { redirect } from "next/navigation";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  // Platform configuration is owned by the super admin.
  if (!user || user.role !== "SUPER_ADMIN") redirect("/admin/dashboard");
  const settings: any = await getSettings();
  const [sms, smsWarning] = await Promise.all([getSmsSettings(), getSmsHealthWarning()]);
  const catalog = (settings.utilityCatalog || []).map((u: any) => `${u.name}:${((u.amount || 0) / 100).toFixed(2)}:${u.type}`).join(", ");
  const template = (key: string) => settings.templates?.find((t: any) => t.key === key)?.body || "";

  return (
    <>
      <PageTitle title="Settings" subtitle="Organization, billing defaults and message templates" />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Organization & billing</h2>
              <p className="mt-1 text-sm text-slate-500">Defaults applied to invoices and messages.</p>
            </div>
            <Modal title="Edit organization settings" size="xl" trigger="Edit">
              <SettingsForm
                values={{
                  orgName: settings.orgName,
                  currency: settings.currency,
                  timezone: settings.timezone,
                  billingDay: settings.defaults?.billingDay || 1,
                  dueDay: settings.defaults?.dueDay || 10,
                  lateFeePercent: settings.defaults?.lateFeePercent || 0,
                  graceDays: settings.defaults?.graceDays || 0,
                  utilityCatalog: catalog,
                  templateReminder: template("RENT_REMINDER"),
                  templateReceived: template("PAYMENT_RECEIVED"),
                  templateOverdue: template("OVERDUE"),
                }}
              />
            </Modal>
          </CardHeader>
          <CardContent className="space-y-3">
            <Row label="Organization" value={settings.orgName} />
            <Row label="Currency" value={settings.currency} />
            <Row label="Timezone" value={settings.timezone} />
            <Row label="Billing / due day" value={`${settings.defaults?.billingDay ?? 1} / ${settings.defaults?.dueDay ?? 10}`} />
            <Row label="Utility catalog" value={`${(settings.utilityCatalog || []).length} items`} />
            <Row label="Message templates" value={`${(settings.templates || []).length} saved`} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Payment SMS</h2>
              <p className="mt-1 text-sm text-slate-500">Gateway, template and test delivery.</p>
            </div>
            <Modal title="Payment SMS" size="xl" trigger="Configure">
              <SmsSettingsCard
                enabled={sms.enabled}
                template={sms.template}
                offlineWarningHours={sms.offlineWarningHours}
                warning={smsWarning}
                orgName={sms.orgName}
              />
            </Modal>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge tone={sms.enabled ? "green" : "slate"}>{sms.enabled ? "Enabled" : "Disabled"}</Badge>
              <span className="text-sm text-slate-500">Warn after {sms.offlineWarningHours}h without a successful SMS</span>
            </div>
            {smsWarning && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{smsWarning}</p>
            )}
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Template</p>
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{sms.template}</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 text-sm last:border-0 last:pb-0">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-900">{value}</span>
    </div>
  );
}
