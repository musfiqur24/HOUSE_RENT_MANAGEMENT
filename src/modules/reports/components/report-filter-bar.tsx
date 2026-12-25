"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Input, Label, NumberInput, Select } from "@/components/ui/primitives";
import type { ReportFilterKey } from "../definitions";
import type { ReportFilterOptions } from "../service";

type Defaults = Record<string, string | undefined>;

/** Shared filter bar: sticky on desktop, compact grid on mobile. */
export function ReportFilterBar({
  filters,
  options,
  defaults,
}: {
  filters: ReportFilterKey[];
  options: ReportFilterOptions;
  defaults: Defaults;
}) {
  const t = useTranslations("reports.filters");
  const common = useTranslations("common");
  const status = useTranslations("status");
  const [buildingId, setBuildingId] = useState(defaults.buildingId || "");

  const floors = options.floors.filter((floor) => !buildingId || floor.buildingId === buildingId);
  const apartments = options.apartments.filter((apartment) => !buildingId || apartment.buildingId === buildingId);
  const show = (key: ReportFilterKey) => filters.includes(key);

  return (
    <form
      method="get"
      onChange={(event: React.ChangeEvent<HTMLFormElement>) => {
        const target = event.target as unknown as HTMLSelectElement;
        // The building select only re-filters the dependent floor/apartment options.
        if (target.tagName === "SELECT" && target.name !== "buildingId") event.currentTarget.requestSubmit();
      }}
      className="sticky top-14 z-10 mb-5 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {show("building") && (
          <Field label={t("building")}>
            <Select name="buildingId" value={buildingId} onChange={(event) => setBuildingId(event.target.value)}>
              <option value="">{common("all")}</option>
              {options.buildings.map((building) => <option key={building.id} value={building.id}>{building.name}</option>)}
            </Select>
          </Field>
        )}
        {show("floor") && (
          <Field label={t("floor")}>
            <Select name="floorId" defaultValue={defaults.floorId || ""}>
              <option value="">{common("all")}</option>
              {floors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}
            </Select>
          </Field>
        )}
        {show("apartment") && (
          <Field label={t("apartment")}>
            <Select name="apartmentId" defaultValue={defaults.apartmentId || ""}>
              <option value="">{common("all")}</option>
              {apartments.map((apartment) => <option key={apartment.id} value={apartment.id}>{apartment.label}</option>)}
            </Select>
          </Field>
        )}
        {show("tenant") && (
          <Field label={t("tenant")}>
            <Select name="tenancyId" defaultValue={defaults.tenancyId || ""}>
              <option value="">{common("all")}</option>
              {options.tenants.map((tenant) => (
                <option key={tenant.tenancyId} value={tenant.tenancyId}>{tenant.name}{tenant.unit ? ` · ${tenant.unit}` : ""}</option>
              ))}
            </Select>
          </Field>
        )}
        {show("admin") && options.admins.length > 0 && (
          <Field label={t("admin")}>
            <Select name="adminId" defaultValue={defaults.adminId || ""}>
              <option value="">{common("all")}</option>
              {options.admins.map((admin) => <option key={admin.id} value={admin.id}>{admin.name}</option>)}
            </Select>
          </Field>
        )}
        {show("range") && (
          <>
            <Field label={t("from")}>
              <Input type="month" name="from" defaultValue={defaults.from || ""} />
            </Field>
            <Field label={t("to")}>
              <Input type="month" name="to" defaultValue={defaults.to || ""} />
            </Field>
          </>
        )}
        {show("month") && (
          <Field label={t("month")}>
            <Input type="month" name="month" defaultValue={defaults.month || ""} />
          </Field>
        )}
        {show("year") && (
          <Field label={t("year")}>
            <NumberInput name="year" min={2000} max={2100} defaultValue={defaults.year || ""} />
          </Field>
        )}
        {show("status") && (
          <Field label={t("status")}>
            <Select name="status" defaultValue={defaults.status || ""}>
              <option value="">{common("all")}</option>
              {["ISSUED", "PARTIALLY_PAID", "PAID", "OVERDUE", "VOID", "DRAFT"].map((value) => (
                <option key={value} value={value}>{status(value as never)}</option>
              ))}
            </Select>
          </Field>
        )}
        {show("groupBy") && (
          <Field label={t("groupBy")}>
            <Select name="groupBy" defaultValue={defaults.groupBy || "tenant"}>
              <option value="tenant">{t("tenant")}</option>
              <option value="building">{t("building")}</option>
            </Select>
          </Field>
        )}
      </div>
      <div className="mt-3 flex items-center gap-2">
        <button type="submit" className="min-h-10 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
          {t("apply")}
        </button>
        <a href="?" className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700">
          {common("reset")}
        </a>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="text-[11px] text-slate-500">{label}</Label>
      {children}
    </div>
  );
}
