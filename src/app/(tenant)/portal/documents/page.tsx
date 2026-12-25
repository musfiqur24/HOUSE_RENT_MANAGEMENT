export const dynamic = "force-dynamic";
import { getCurrentUser } from "@/lib/current-user";
import { getActiveTenancyForUser } from "@/modules/tenancies/repository";
import { PageTitle, Card, CardContent, EmptyState } from "@/components/ui/primitives";
import { getTranslations } from "next-intl/server";

type TenantDocument = { url?: string; name?: string; type?: string; size?: number; uploadedAt?: string | Date };

export default async function TenantDocumentsPage() {
  const user = await getCurrentUser();
  if (!user?.tenancyId) return null;
  const tenancy = await getActiveTenancyForUser(user.sub);
  const t = await getTranslations("documents");
  const tenancyWithDocs = tenancy as { documents?: TenantDocument[]; document?: TenantDocument } | null;
  const documents: TenantDocument[] = tenancyWithDocs?.documents ?? (tenancyWithDocs?.document?.url ? [tenancyWithDocs.document] : []);

  return (
    <>
      <PageTitle title={t("title")} subtitle={t("subtitle")} />
      {documents.length === 0 ? (
        <EmptyState title={t("empty")} />
      ) : (
        <div className="space-y-3">
          {documents.map((doc, index) => (
            <Card key={`${doc.url || doc.name || "document"}-${index}`}>
              <CardContent className="flex items-center justify-between gap-3 p-4 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{doc.name || "document"}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {[doc.type, doc.size ? `${Math.max(1, Math.round(doc.size / 1024))} KB` : null, doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleDateString() : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {doc.url && (
                  <a href={doc.url} target="_blank" rel="noreferrer" className="shrink-0 font-medium text-brand-700 hover:underline">
                    {t("view")}
                  </a>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
