"use client";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { createAnnouncementAction } from "@/modules/notifications/actions";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";
import { FormActions } from "@/components/ui/form-actions";

export function CreateAnnouncementForm() {
  const t = useTranslations("announcements");
  const [state, action, pending] = useActionState(createAnnouncementAction, null as any);
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="titleEn">{t("titleEn")}</Label>
          <Input id="titleEn" name="titleEn" required />
        </div>
        <div>
          <Label htmlFor="titleBn">{t("titleBn")}</Label>
          <Input id="titleBn" name="titleBn" lang="bn" />
        </div>
      </div>
      <div>
        <Label htmlFor="bodyEn">{t("bodyEn")}</Label>
        <Textarea id="bodyEn" name="bodyEn" rows={4} required />
      </div>
      <div>
        <Label htmlFor="bodyBn">{t("bodyBn")}</Label>
        <Textarea id="bodyBn" name="bodyBn" rows={4} lang="bn" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="targetType">{t("target")}</Label>
          <Select id="targetType" name="targetType" defaultValue="ALL">
            <option value="ALL">{t("targetAll")}</option>
            <option value="BUILDING">{t("targetBuilding")}</option>
            <option value="FLOOR">{t("targetFloor")}</option>
            <option value="APARTMENTS">{t("targetApartments")}</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="targetIds">{t("targetIds")}</Label>
          <Input id="targetIds" name="targetIds" placeholder="id1, id2" />
        </div>
        <div>
          <Label htmlFor="publishAt">{t("publishAt")}</Label>
          <Input id="publishAt" name="publishAt" type="datetime-local" />
        </div>
        <div>
          <Label htmlFor="expiresAt">{t("expiresAt")}</Label>
          <Input id="expiresAt" name="expiresAt" type="datetime-local" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="sendSms" value="yes" /> {t("sendSms")}</label>
      {state && !state.ok && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-700">{state.message}</p>}
      <FormActions>
        <Button type="submit" loading={pending}>{t("publish")}</Button>
      </FormActions>
    </form>
  );
}
