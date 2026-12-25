export const dynamic = "force-dynamic";
import { PageTitle, Card, CardContent } from "@/components/ui/primitives";
import { getTranslations } from "next-intl/server";

export default async function TenantHelpPage() {
  const t = await getTranslations("help");

  return (
    <>
      <PageTitle title={t("title")} subtitle={t("subtitle")} />
      <div className="space-y-4">
        <Card>
          <CardContent className="p-5">
            <h2 className="font-semibold">{t("faqPayTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("faqPayBody")}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <h2 className="font-semibold">{t("faqInvoiceTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("faqInvoiceBody")}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <h2 className="font-semibold">{t("contactTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">{t("contactBody")}</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
