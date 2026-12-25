import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { AppError } from "@/lib/errors";
import { env } from "@/lib/env";
import { toMinor } from "@/lib/money";
import { daysOverdue } from "@/modules/payments/allocation";
import { getTenancyStatement, recordPayment } from "@/modules/payments/service";
import {
  addMaintenanceReply,
  createMaintenanceRequest,
  getMaintenanceRequest,
  listMaintenanceRequests,
} from "@/modules/maintenance/service";
import { getManagerContactForTenancy, getTenantDashboard } from "@/modules/tenancies/service";
import { InvoiceModel, PaymentModel } from "@/modules/billing/model";
import { PaymentAllocationModel } from "@/modules/payments/model";
import { MobileIdempotencyModel } from "@/modules/mobile-auth/model";
import { TenancyModel, TenantProfileModel } from "@/modules/tenancies/model";
import { ApartmentModel, BuildingModel, FloorModel } from "@/modules/properties/model";
import { NotificationModel } from "@/modules/notifications/model";
import {
  listAnnouncementsForTenant,
  listNotificationsForUser,
  localizedAnnouncement,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/modules/notifications/service";
import { getPaymentGateway, isMockGatewayDisabledInProduction } from "@/integrations/payment";
import { getSettings } from "@/modules/settings/service";
import { writeAudit } from "@/modules/audit/service";
import type { MobileViewer } from "@/modules/mobile-auth/service";
import { invoiceListSchema, paginationSchema, profileUpdateSchema, statementQuerySchema, tenantPaymentSchema } from "./schema";
import { localizeNotification } from "@/modules/mobile/i18n";

const pageMeta = (page: number, pageSize: number, total: number) => ({
  page,
  pageSize,
  total,
  totalPages: Math.max(1, Math.ceil(total / pageSize)),
});

async function tenantContext(viewer: MobileViewer) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const tenancy: any = await TenancyModel.findOne({ _id: viewer.tenancyId, userId: viewer.sub }).lean();
  if (!tenancy) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const [profile, apartment, building] = await Promise.all([
    TenantProfileModel.findById(tenancy.tenantProfileId).lean(),
    ApartmentModel.findById(tenancy.apartmentId).lean(),
    ApartmentModel.findById(tenancy.apartmentId).then((unit: any) => (unit ? BuildingModel.findById(unit.buildingId).lean() : null)),
  ]);
  return { tenancy, profile, apartment, building };
}

function invoiceDto(invoice: any) {
  return {
    id: String(invoice._id),
    period: invoice.period,
    invoiceNo: invoice.invoiceNo,
    status: invoice.status,
    total: invoice.total,
    paidAmount: invoice.paidAmount,
    balance: invoice.balance,
    dueDate: invoice.dueDate,
    daysOverdue: daysOverdue(invoice.dueDate),
    lineItems: invoice.lineItems || [],
  };
}

export async function getMobileMe(viewer: MobileViewer) {
  const { tenancy, profile, apartment, building } = await tenantContext(viewer);
  return {
    user: {
      id: viewer.sub,
      name: viewer.user.name,
      email: viewer.user.email || "",
      phone: viewer.user.phone || "",
      locale: viewer.locale,
      mustChangePassword: viewer.mustChangePassword,
    },
    profile,
    apartment: apartment
      ? { id: String((apartment as any)._id), unitCode: (apartment as any).unitCode, building: (building as any)?.name || "" }
      : null,
    lease: {
      tenancyId: String(tenancy._id),
      startDate: tenancy.startDate,
      endDate: tenancy.endDate,
      leaseEndDate: tenancy.leaseEndDate,
      status: tenancy.status,
      monthlyRent: tenancy.monthlyRent,
      deposit: tenancy.deposit,
    },
  };
}

export async function updateMobileMe(viewer: MobileViewer, input: unknown) {
  const data = profileUpdateSchema.parse(input);
  const { tenancy, profile } = await tenantContext(viewer);
  if (!profile) throw new AppError("Tenant profile not found", 404, "NOT_FOUND");

  const profileUpdate: Record<string, unknown> = {};
  for (const key of ["address", "occupation", "familyMembers"] as const) if (data[key] !== undefined) profileUpdate[key] = data[key];
  if (data.emergencyName !== undefined) profileUpdate["emergencyContact.name"] = data.emergencyName || undefined;
  if (data.emergencyPhone !== undefined) profileUpdate["emergencyContact.phone"] = data.emergencyPhone || undefined;
  if (data.emergencyRelation !== undefined) profileUpdate["emergencyContact.relation"] = data.emergencyRelation || undefined;
  if (Object.keys(profileUpdate).length) await TenantProfileModel.updateOne({ _id: (profile as any)._id }, { $set: profileUpdate });

  const userUpdate: Record<string, unknown> = {};
  if (data.name) userUpdate.name = data.name;
  if (data.email !== undefined) userUpdate.email = data.email || undefined;
  if (Object.keys(userUpdate).length) {
    await (await import("@/modules/auth/model")).UserModel.updateOne({ _id: viewer.sub }, { $set: userUpdate });
  }
  await writeAudit({ ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined, actorId: viewer.sub, action: "mobile.profile_update", entityType: "TenantProfile", entityId: String((profile as any)._id), after: data });
  return getMobileMe(viewer);
}

export async function getMobileTenancy(viewer: MobileViewer) {
  const { tenancy, apartment, building } = await tenantContext(viewer);
  const floor = apartment ? await FloorModel.findById((apartment as any).floorId).lean() : null;
  return {
    tenancyId: String(tenancy._id),
    status: tenancy.status,
    startDate: tenancy.startDate,
    endDate: tenancy.endDate,
    leaseEndDate: tenancy.leaseEndDate,
    monthlyRent: tenancy.monthlyRent,
    baseRent: tenancy.baseRent,
    deposit: tenancy.deposit,
    billingDay: tenancy.billingDay,
    dueDay: tenancy.dueDay,
    chargeTemplate: tenancy.chargeTemplate || [],
    manager: await getManagerContactForTenancy(tenancy),
    apartment: apartment
      ? {
          id: String((apartment as any)._id),
          unitCode: (apartment as any).unitCode,
          bedrooms: (apartment as any).bedrooms,
          bathrooms: (apartment as any).bathrooms,
          sizeSqft: (apartment as any).sizeSqft,
          building: (building as any)?.name || "",
          floor: (floor as any)?.label || "",
        }
      : null,
  };
}

export async function getMobileSummary(viewer: MobileViewer) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const [{ tenancy }, dash] = await Promise.all([tenantContext(viewer), getTenantDashboard(viewer.tenancyId, viewer)]);
  const announcements = await listAnnouncementsForTenant({
    apartmentId: String(tenancy.apartmentId),
    startDate: new Date(tenancy.startDate),
    ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
  });
  const latest = announcements[0] ? localizedAnnouncement(announcements[0], viewer.locale) : null;
  return {
    ...dash.summary,
    totalDue: dash.totalDue,
    nextDueDate: dash.nextDueDate,
    nextDueAmount: dash.nextDueAmount,
    unpaidMonths: dash.unpaidMonths,
    rent: dash.rent,
    charges: dash.charges,
    pendingCount: dash.pendingCount,
    pendingAmount: dash.pendingAmount,
    lastPaymentAt: dash.lastPaymentAt,
    latestAnnouncement: latest,
  };
}

export async function listMobileInvoices(viewer: MobileViewer, query: unknown) {
  const data = invoiceListSchema.parse(query);
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const match: Record<string, unknown> = { tenancyId: viewer.tenancyId };
  if (data.status) match.status = data.status;
  const [items, total] = await Promise.all([
    InvoiceModel.find(match).sort({ period: -1 }).skip((data.page - 1) * data.pageSize).limit(data.pageSize).lean(),
    InvoiceModel.countDocuments(match),
  ]);
  return { items: items.map(invoiceDto), meta: pageMeta(data.page, data.pageSize, total) };
}

export async function getMobileInvoice(viewer: MobileViewer, id: string) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const invoice: any = await InvoiceModel.findOne({ _id: id, tenancyId: viewer.tenancyId }).lean();
  if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  const allocations: any[] = await PaymentAllocationModel.find({ invoiceId: invoice._id, reversedAt: { $exists: false } }).sort({ createdAt: 1 }).lean();
  const payments = await PaymentModel.find({ _id: { $in: allocations.map((allocation) => allocation.paymentId).filter(Boolean) } })
    .select("receiptNo paidAt method")
    .lean();
  const paymentById = new Map(payments.map((payment: any) => [String(payment._id), payment]));
  return {
    ...invoiceDto(invoice),
    paidFromAdvance: allocations.filter((allocation: any) => allocation.source === "CREDIT").reduce((sum: number, allocation: any) => sum + allocation.amount, 0),
    allocations: allocations.map((allocation) => {
      const payment: any = allocation.paymentId ? paymentById.get(String(allocation.paymentId)) : null;
      return {
        id: String(allocation._id),
        source: allocation.source,
        amount: allocation.amount,
        receiptNo: payment?.receiptNo,
        paidAt: payment?.paidAt,
        method: payment?.method,
      };
    }),
  };
}

export async function getMobileStatement(viewer: MobileViewer, query: unknown) {
  const data = statementQuerySchema.parse(query);
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const statement = await getTenancyStatement(viewer.tenancyId, viewer, {
    type: data.type,
    from: data.from ? new Date(`${data.from}T00:00:00`) : undefined,
    to: data.to ? new Date(`${data.to}T23:59:59`) : undefined,
  });
  const skip = (data.page - 1) * data.pageSize;
  return {
    summary: statement.summary,
    months: statement.months,
    ledger: statement.ledger.slice(skip, skip + data.pageSize),
    ledgerSummary: statement.ledgerSummary,
    meta: pageMeta(data.page, data.pageSize, statement.ledger.length),
  };
}

export async function listMobilePayments(viewer: MobileViewer, query: unknown) {
  const data = paginationSchema.parse(query);
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const match = { tenancyId: viewer.tenancyId };
  const [items, total] = await Promise.all([
    PaymentModel.find(match).sort({ paidAt: -1 }).skip((data.page - 1) * data.pageSize).limit(data.pageSize).lean(),
    PaymentModel.countDocuments(match),
  ]);
  const allocations: any[] = await PaymentAllocationModel.find({ paymentId: { $in: items.map((item: any) => item._id) }, reversedAt: { $exists: false } }).lean();
  const invoices = await InvoiceModel.find({ _id: { $in: allocations.map((allocation) => allocation.invoiceId) } }).select("period").lean();
  const periodById = new Map(invoices.map((invoice: any) => [String(invoice._id), invoice.period]));
  return {
    items: (items as any[]).map((payment) => ({
      id: String(payment._id),
      amount: payment.amount,
      method: payment.method,
      status: payment.status,
      receiptNo: payment.receiptNo,
      reference: payment.reference,
      paidAt: payment.paidAt,
      source: payment.source,
      note: payment.note,
      creditAmount: payment.creditAmount || 0,
      allocations: allocations
        .filter((allocation) => String(allocation.paymentId) === String(payment._id))
        .map((allocation) => ({ invoiceId: String(allocation.invoiceId), period: periodById.get(String(allocation.invoiceId)), amount: allocation.amount })),
    })),
    meta: pageMeta(data.page, data.pageSize, total),
  };
}

async function claimIdempotency(userId: string, key: string, endpoint: string) {
  const existing: any = await MobileIdempotencyModel.findOne({ userId, key }).lean();
  if (existing) {
    if (existing.status === "COMPLETED") return { response: existing.response, lockId: null };
    if (existing.status !== "FAILED") throw new AppError("This request is already in progress", 409, "DUPLICATE_REQUEST");
    // A failed attempt may be retried with the same key.
    await MobileIdempotencyModel.deleteOne({ _id: existing._id });
  }
  try {
    const lock = await MobileIdempotencyModel.create({ userId, key, endpoint, expiresAt: new Date(Date.now() + 86_400_000) });
    return { response: null, lockId: String(lock._id) };
  } catch (error: any) {
    if (error?.code === 11000) throw new AppError("This request is already in progress", 409, "DUPLICATE_REQUEST");
    throw error;
  }
}

async function completeIdempotency(lockId: string | null, response: unknown, status: "COMPLETED" | "FAILED" = "COMPLETED") {
  if (!lockId) return;
  await MobileIdempotencyModel.updateOne({ _id: lockId }, { $set: { status, response } });
}

/** Online checkout (gateway) or a manual claim. Idempotency key is required. */
export async function createMobilePayment(viewer: MobileViewer, input: unknown) {
  const data = tenantPaymentSchema.parse(input);
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  if (data.invoiceId) {
    const invoice = await InvoiceModel.findOne({ _id: data.invoiceId, tenancyId: viewer.tenancyId }).lean();
    if (!invoice) throw new AppError("Invoice not found", 404, "NOT_FOUND");
  }
  const endpoint = `tenant.payment.${data.mode}`;
  const { response: cached, lockId } = await claimIdempotency(viewer.sub, data.idempotencyKey, endpoint);
  if (cached) return cached;

  try {
    let response: Record<string, unknown>;
    if (data.mode === "ONLINE") {
      if (isMockGatewayDisabledInProduction()) throw new AppError("Online payments are not available", 503, "GATEWAY_DISABLED");
      const settings: any = await getSettings();
      const gateway = getPaymentGateway();
      const result = await gateway.createPayment({
        amount: toMinor(data.amount),
        currency: settings?.currency || "BDT",
        tenancyId: viewer.tenancyId,
        invoiceId: data.invoiceId,
        customerPhone: viewer.phone,
        callbackUrl: `${env.APP_URL}/api/webhooks/payment`,
        returnUrl: `${env.APP_URL}/payment-result`,
      });
      response = {
        mode: "ONLINE",
        orderId: result.gatewayOrderId,
        checkoutUrl: result.paymentUrl.startsWith("http") ? result.paymentUrl : `${env.APP_URL.replace(/\/+$/, "")}${result.paymentUrl}`,
        returnDeepLink: `${env.MOBILE_DEEP_LINK_SCHEME}://payment/result?orderId=${encodeURIComponent(result.gatewayOrderId)}`,
      };
    } else {
      if (data.method !== "CASH" && !data.transactionId) throw new AppError("Transaction ID is required", 400, "VALIDATION");
      const payment: any = await recordPayment({
        tenancyId: viewer.tenancyId,
        amountMinor: toMinor(data.amount),
        method: data.method,
        reference: data.transactionId || undefined,
        paidAt: data.paidAt ? new Date(data.paidAt) : undefined,
        note: data.note,
        proofUrl: data.proofUrl,
        source: "TENANT_CLAIM",
        confirm: false,
      });
      response = { mode: "CLAIM", paymentId: String(payment._id), status: payment.status };
    }
    await completeIdempotency(lockId, response);
    return response;
  } catch (error) {
    await completeIdempotency(lockId, null, "FAILED");
    throw error;
  }
}

export async function getMobilePayment(viewer: MobileViewer, id: string) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const payment: any = await PaymentModel.findOne({ _id: id, tenancyId: viewer.tenancyId }).lean();
  if (!payment) throw new AppError("Payment not found", 404, "NOT_FOUND");
  const allocations = await PaymentAllocationModel.find({ paymentId: payment._id, reversedAt: { $exists: false } }).lean();
  return {
    id: String(payment._id),
    amount: payment.amount,
    method: payment.method,
    status: payment.status,
    receiptNo: payment.receiptNo,
    reference: payment.reference,
    paidAt: payment.paidAt,
    creditAmount: payment.creditAmount || 0,
    note: payment.note,
    allocations: allocations.map((allocation: any) => ({ invoiceId: String(allocation.invoiceId), amount: allocation.amount, source: allocation.source })),
  };
}

/** Poll a gateway order after returning from the in-app browser. The webhook remains the source of truth. */
export async function getGatewayPaymentStatus(viewer: MobileViewer, orderId: string) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  const payment: any = await PaymentModel.findOne({ "gateway.orderId": orderId, tenancyId: viewer.tenancyId }).select("_id status receiptNo amount").lean();
  if (!payment) return { state: "PENDING", paymentId: null, receiptNo: null };
  return { state: payment.status, paymentId: String(payment._id), receiptNo: payment.receiptNo || null, amount: payment.amount };
}

export async function listMobileNotifications(viewer: MobileViewer, query: unknown) {
  const data = paginationSchema.parse(query);
  const { items, unread, total } = await listNotificationsForUser(viewer, { limit: data.pageSize, skip: (data.page - 1) * data.pageSize });
  return { items: items.map((item: any) => localizeNotification(item, viewer.locale)), unread, meta: pageMeta(data.page, data.pageSize, total) };
}

export async function readMobileNotification(viewer: MobileViewer, id: string) {
  const query: Record<string, any> = { _id: id, userId: viewer.sub };
  if (viewer.role === "TENANT") {
    query.$or = [{ tenantScopeId: viewer.tenancyId }, { tenantScopeId: { $exists: false } }];
  }
  const note = await NotificationModel.findOne(query).lean();
  if (!note) throw new AppError("Notification not found", 404, "NOT_FOUND");
  await markNotificationRead(viewer.sub, id);
  return { ok: true };
}

export async function readAllMobileNotifications(viewer: MobileViewer) {
  const count = await markAllNotificationsRead(viewer.sub);
  return { updated: count };
}

export async function listMobileAnnouncements(viewer: MobileViewer) {
  const { tenancy } = await tenantContext(viewer);
  const items = await listAnnouncementsForTenant({
    apartmentId: String(tenancy.apartmentId),
    startDate: new Date(tenancy.startDate),
    ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
  });
  return items.map((announcement: any) => {
    const content = localizedAnnouncement(announcement, viewer.locale);
    return {
      id: String(announcement._id),
      title: content.title,
      body: content.body,
      fallback: content.fallback,
      publishAt: announcement.publishAt,
      expiresAt: announcement.expiresAt,
    };
  });
}

export async function getMobileAnnouncement(viewer: MobileViewer, id: string) {
  const items = await listMobileAnnouncements(viewer);
  const announcement = items.find((item: any) => item.id === id);
  if (!announcement) throw new AppError("Announcement not found", 404, "NOT_FOUND");
  return announcement;
}

/** Saves a payment proof file under /public/uploads (size/type checked). */
export async function saveMobileUpload(file: File) {
  const allowed = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
  if (!allowed.includes(file.type)) throw new AppError("Only PNG, JPEG, WebP or PDF files are allowed", 400, "BAD_FILE_TYPE");
  if (file.size > 5 * 1024 * 1024) throw new AppError("File is larger than 5 MB", 400, "FILE_TOO_LARGE");
  const extension = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const name = `${new Date().toISOString().slice(0, 10)}-${randomBytes(12).toString("hex")}.${extension}`;
  const directory = path.join(process.cwd(), "public", "uploads", "claims");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), Buffer.from(await file.arrayBuffer()));
  return { url: `/uploads/claims/${name}`, name, size: file.size, type: file.type };
}

export async function listMobileMaintenanceRequests(viewer: MobileViewer) {
  return listMaintenanceRequests(viewer);
}

export async function createMobileMaintenanceRequest(viewer: MobileViewer, input: unknown) {
  if (!viewer.tenancyId) throw new AppError("No active tenancy", 403, "NO_TENANCY");
  return createMaintenanceRequest(viewer.sub, viewer.tenancyId, input, viewer);
}

export async function getMobileMaintenanceRequest(viewer: MobileViewer, id: string) {
  return getMaintenanceRequest(id, viewer);
}

export async function replyMobileMaintenanceRequest(viewer: MobileViewer, id: string, input: unknown) {
  return addMaintenanceReply(viewer.sub, id, input, viewer);
}
