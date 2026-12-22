import { NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import { getTenancyStatement } from "@/modules/payments/service";
import { TenancyModel } from "@/modules/tenancies/model";
import { writeAudit } from "@/modules/audit/service";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { pdfTranslator } from "@/i18n/messages";

export const dynamic = "force-dynamic";

const filterSchema = z.object({
  type: z.enum(["INVOICE", "PAYMENT", "ADJUSTMENT", "CREDIT_APPLIED", "REVERSAL"]).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function csvEscape(value: unknown) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
    if (!rateLimit(clientKey(request, `statement-csv:${user.sub}`), 10, 60_000).allowed) {
      throw new AppError("Too many requests", 429, "RATE_LIMITED");
    }
    const { id } = await ctx.params;
    const parsed = filterSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) throw new AppError("Invalid filters", 400, "BAD_REQUEST");
    const { type, from, to } = parsed.data;
    const statement = await getTenancyStatement(id, user, {
      type,
      from: from ? new Date(`${from}T00:00:00`) : undefined,
      to: to ? new Date(`${to}T23:59:59`) : undefined,
    });
    const tenancy: any = await TenancyModel.findById(id).lean();
    if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
    const locale = await getLocale();
    const t = pdfTranslator(locale);
    const header = [
      t("payments.ledger.date"),
      t("payments.ledger.type"),
      t("payments.ledger.reference"),
      t("payments.ledger.note"),
      t("payments.ledger.debit"),
      t("payments.ledger.credit"),
      t("payments.ledger.balance"),
    ];
    const lines = [
      header,
      ...statement.ledger.map((entry: any) => [
        entry.date ? new Date(entry.date).toISOString().slice(0, 10) : "",
        entry.type,
        entry.refType || "",
        entry.note || "",
        (Number(entry.debit || 0) / 100).toFixed(2),
        (Number(entry.credit || 0) / 100).toFixed(2),
        (Number(entry.runningBalance || 0) / 100).toFixed(2),
      ]),
      ["", "", "", t("payments.ledger.closing"), (statement.ledgerSummary.debit / 100).toFixed(2), (statement.ledgerSummary.credit / 100).toFixed(2), (statement.ledgerSummary.closingBalance / 100).toFixed(2)],
    ];
    const csv = lines.map((line) => line.map(csvEscape).join(",")).join("\r\n");

    await writeAudit({
      ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
      actorId: user.sub,
      action: user.role === "TENANT" ? "statement.self_export" : "statement.export",
      entityType: "Tenancy",
      entityId: id,
      after: { format: "csv", type, from, to },
    });

    return new Response(`\uFEFF${csv}`, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="statement-${id.slice(-6)}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AppError) return new Response(JSON.stringify({ error: err.message }), { status: err.status });
    console.error("[statement-csv] failed", err);
    return new Response(JSON.stringify({ error: "Failed to export statement" }), { status: 500 });
  }
}
