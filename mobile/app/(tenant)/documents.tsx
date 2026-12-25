import { useTranslation } from "react-i18next";
import { AppHeader } from "@/components/layout/AppHeader";
import { Screen } from "@/components/layout/Screen";
import { EmptyState } from "@/components/ui/primitives";

export default function TenantDocumentsScreen() {
  const { t } = useTranslation();

  return (
    <>
      <AppHeader title={t("tenant.documents.title")} back />
      <Screen>
        <EmptyState title={t("tenant.documents.emptyTitle")} hint={t("tenant.documents.emptyBody")} />
      </Screen>
    </>
  );
}
