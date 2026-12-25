export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent, Badge, EmptyState } from "@/components/ui/primitives";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { getManagerContactForTenancy, getTenantDashboard } from "@/modules/tenancies/service";
import { chargesForPeriod } from "@/modules/billing/service";
import { connectDB } from "@/lib/db";
import { ApartmentModel } from "@/modules/properties/model";
import { getBuilding, listFloors } from "@/modules/properties/repository";
import { monthKey } from "@/lib/utils";
import { LifeBuoy } from "lucide-react";
import { listAnnouncementsForTenant, localizedAnnouncement } from "@/modules/notifications/service";
import { getCurrentUser } from "@/lib/current-user";
import { formatMoneyLocalized, formatMonthLabel } from "@/lib/format";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";

const STATUS_TONE: Record<string, "green" | "red" | "amber" | "blue" | "slate"> = {
  PAID: "green",
  OVERDUE: "red",
  PARTIALLY_PAID: "amber",
  ISSUED: "blue",
  DRAFT: "slate",
};

export default async function TenantDashboard() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const tenancy = await getActiveTenancyForUser(user.sub);
  if (!tenancy) return null;
  const [dash, locale, t] = await Promise.all([
    getTenantDashboard(user.tenancyId, user),
    getLocale(),
    getTranslations("tenantDashboard"),
  ]);
  const announcements = await listAnnouncementsForTenant({
    apartmentId: String(tenancy.apartmentId),
    startDate: new Date(tenancy.startDate),
    ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
  });
  await connectDB();
  const apartment = await ApartmentModel.findById(tenancy.apartmentId).lean();
  const building = apartment ? await getBuilding(String(apartment.buildingId)) : null;
  const floors = building ? await listFloors(String(building._id)) : [];
  const floor = floors.find((f) => String(f._id) === String(apartment?.floorId));
  const manager = await getManagerContactForTenancy(tenancy);
  const charges = chargesForPeriod(tenancy, monthKey(new Date()));
  const dateLocale = locale === "bn" ? "bn-BD" : "en-GB";
  const money = (value: number) => formatMoneyLocalized(value, locale);

  return (
    <>
      <PageTitle
        title={t("greeting", { name: user.name })}
        subtitle={t("subtitle")}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/portal/payments" className="inline-flex min-h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700">
              {t("payRent")}
            </Link>
            <Link href="/portal/payments" className="inline-flex min-h-10 items-center rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
              {t("viewStatement")}
            </Link>
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{t("totalDue")}</p><p className="mt-1 text-3xl font-semibold text-slate-900">{money(dash.totalDue)}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{t("nextDueDate")}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{dash.nextDueDate ? new Date(dash.nextDueDate).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB") : "—"}</p>{dash.nextDueAmount > 0 && <p className="mt-1 text-sm text-slate-500">{money(dash.nextDueAmount)}</p>}</CardContent></Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-slate-600">{t("monthlyRent")}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">{money(dash.rent)}</p>
          </CardContent>
        </Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{t("lastPayment")}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{dash.lastPaymentAmount ? money(dash.lastPaymentAmount) : "—"}</p>{dash.lastPaymentAt && <p className="mt-1 text-sm text-slate-500">{new Date(dash.lastPaymentAt).toLocaleDateString(locale === "bn" ? "bn-BD" : "en-GB")}</p>}</CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{t("creditAvailable")}</p><p className="mt-1 text-2xl font-semibold text-brand-700">{money(dash.summary.credit)}</p></CardContent></Card>
        <Card><CardContent className="p-5"><p className="text-sm text-slate-600">{t("pendingPayments")}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{dash.pendingCount > 0 ? money(dash.pendingAmount) : "—"}</p><p className="mt-1 text-sm text-slate-500">{t("pendingHint", { count: dash.pendingCount })}</p></CardContent></Card>
      </div>
      <div className="mt-6">
        <Card>
          <CardContent className="p-5">
            <h2 className="font-semibold">{t("myTenancy")}</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Info label={t("building")} value={building?.name || "—"} />
              <Info label={t("unit")} value={apartment?.unitCode || "—"} />
              <Info label={t("floor")} value={floor?.label || "—"} />
              <Info label={t("leaseStart")} value={new Date(tenancy.startDate).toLocaleDateString(dateLocale)} />
              <Info label={t("leaseEnd")} value={tenancy.leaseEndDate ? new Date(tenancy.leaseEndDate).toLocaleDateString(dateLocale) : "—"} />
              <Info label={t("deposit")} value={money(tenancy.deposit || 0)} />
              <Info label={t("billingDueDay")} value={`${tenancy.billingDay} / ${tenancy.dueDay}`} />
              <Info
                label={t("manager")}
                value={
                  manager ? (
                    <>
                      {manager.name || "—"}
                      {manager.phone && (
                        <>
                          <br />
                          <a className="text-brand-700 hover:underline" href={`tel:${manager.phone}`}>{manager.phone}</a>
                        </>
                      )}
                      {manager.email && (
                        <>
                          <br />
                          <a className="break-all text-brand-700 hover:underline" href={`mailto:${manager.email}`}>{manager.email}</a>
                        </>
                      )}
                    </>
                  ) : (
                    "—"
                  )
                }
              />
            </div>
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="text-xs uppercase tracking-wide text-slate-500">{t("charges")}</p>
              {charges.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500">—</p>
              ) : (
                charges.map((charge: { name: string; amount: number }) => (
                  <div key={charge.name} className="mt-1 flex items-center justify-between text-sm">
                    <span>{charge.name}</span>
                    <span className="font-medium tabular-nums">{money(charge.amount || 0)}</span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t("recentInvoices")}</h2>
              <Link className="text-sm text-brand-700" href="/portal/invoices">{t("viewAll")}</Link>
            </div>
            {dash.recentInvoices.length === 0 ? (
              <div className="mt-3"><EmptyState title={t("noInvoices")} /></div>
            ) : (
              <div className="mt-3 space-y-2">
                {dash.recentInvoices.map((invoice) => (
                  <Link key={invoice.invoiceId} href={`/portal/invoices/${invoice.invoiceId}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
                    <span>{formatMonthLabel(invoice.period, locale)}</span>
                    <span className="flex items-center gap-2 font-medium tabular-nums">{money(invoice.balance > 0 ? invoice.balance : invoice.total)} <Badge tone={STATUS_TONE[invoice.status] || "slate"}>{invoice.status}</Badge></span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">{t("announcements")}</h2>
              <Link className="text-sm text-brand-700" href="/portal/announcements">{t("viewAll")}</Link>
            </div>
            {announcements.length === 0 ? (
              <div className="mt-3"><EmptyState title={t("noAnnouncements")} /></div>
            ) : (
              <div className="mt-3 space-y-3">
                {announcements.slice(0, 5).map((announcement) => {
                  const content = localizedAnnouncement(announcement, locale);
                  return (
                    <div key={String(announcement._id)}>
                      <p className="font-medium text-slate-900">{content.title}</p>
                      <p className="line-clamp-2 text-sm text-slate-600">{content.body}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 flex justify-end">
        <Card className="w-full max-w-md">
          <CardContent className="p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <LifeBuoy className="h-4 w-4 text-brand-700" aria-hidden />
              {t("helpTitle")}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t("helpBody")}</p>
            <Link href="/portal/help" className="mt-2 inline-block text-sm font-medium text-brand-700 hover:underline">
              {t("viewAllHelp")}
            </Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <div className="mt-0.5 break-words text-sm font-medium text-slate-900">{value}</div>
    </div>
  );
}
