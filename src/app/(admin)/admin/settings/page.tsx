import { PageTitle } from "@/components/ui/primitives";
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
      <div className="space-y-6">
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
        <SmsSettingsCard
          enabled={sms.enabled}
          template={sms.template}
          offlineWarningHours={sms.offlineWarningHours}
          warning={smsWarning}
          orgName={sms.orgName}
        />
      </div>
    </>
  );
}
