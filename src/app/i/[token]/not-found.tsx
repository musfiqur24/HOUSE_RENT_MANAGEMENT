import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/primitives";
import { FileWarning } from "lucide-react";

/** Same generic message for invalid, expired and revoked tokens. */
export default async function PublicInvoiceNotFound() {
  const t = await getTranslations();
  return (
    <div className="min-h-screen bg-slate-100 px-4 py-16">
      <Card className="mx-auto max-w-md">
        <CardContent className="space-y-3 p-8 text-center">
          <FileWarning className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="text-lg font-semibold">{t("publicInvoice.notFoundTitle")}</h1>
          <p className="text-sm text-slate-600">{t("publicInvoice.notFoundBody")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
