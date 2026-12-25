import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertOwner, ownerFilter, type Viewer } from "@/lib/access";
import { TenancyModel } from "@/modules/tenancies/model";
import { writeAudit } from "@/modules/audit/service";
import { notifyAdmins, notifyUsers } from "@/modules/notifications/service";
import { MaintenanceRequestModel, MAINTENANCE_STATUSES, type MaintenanceStatus } from "./model";
import { createMaintenanceSchema, maintenanceReplySchema, maintenanceStatusSchema } from "./schema";

export type MaintenanceViewer = Viewer & { tenancyId?: string };

function assertTenantOwns(viewer: MaintenanceViewer | undefined, tenancy: { _id: unknown; userId: unknown }, actorId: string) {
  if (String(tenancy.userId) !== actorId) throw new AppError("Forbidden", 403, "FORBIDDEN");
  if (viewer?.role === "TENANT" && String(tenancy._id) !== viewer.tenancyId) {
    throw new AppError("Forbidden", 403, "FORBIDDEN");
  }
}

function assertCanRead(viewer: MaintenanceViewer | undefined, doc: { tenancyId: unknown; ownerId?: unknown }) {
  if (!viewer) return;
  if (viewer.role === "TENANT") {
    if (String(doc.tenancyId) !== (viewer.tenancyId || "")) throw new AppError("Request not found", 404, "NOT_FOUND");
    return;
  }
  assertOwner(viewer, doc.ownerId);
}

/** Tenant creates a maintenance request for their active tenancy; workspace admins are notified. */
export async function createMaintenanceRequest(actorId: string, tenancyId: string, input: unknown, viewer?: MaintenanceViewer) {
  const data = createMaintenanceSchema.parse(input);
  await connectDB();
  const tenancy = await TenancyModel.findById(tenancyId).lean();
  if (!tenancy) throw new AppError("Tenancy not found", 404, "NOT_FOUND");
  assertTenantOwns(viewer, tenancy, actorId);

  const created = await MaintenanceRequestModel.create({
    ownerId: tenancy.ownerId,
    tenancyId: tenancy._id,
    apartmentId: tenancy.apartmentId,
    createdBy: actorId,
    title: data.title,
    description: data.description,
    photos: data.photos || [],
    status: "PENDING",
    replies: [],
  });
  await writeAudit({
    ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
    actorId,
    action: "maintenance.create",
    entityType: "MaintenanceRequest",
    entityId: String(created._id),
    after: { title: data.title, status: "PENDING" },
  });
  await notifyAdmins({
    ownerId: tenancy.ownerId ? String(tenancy.ownerId) : undefined,
    type: "MAINTENANCE_CREATED",
    title: `New maintenance request: ${data.title}`,
    body: data.description,
    link: `/admin/maintenance/${String(created._id)}`,
  });
  return created.toObject();
}

/** Tenants see only their tenancy's requests; admins see their workspace's (optional status filter). */
export async function listMaintenanceRequests(viewer?: MaintenanceViewer, filter: { status?: string } = {}) {
  await connectDB();
  const query: Record<string, unknown> = {};
  if (viewer?.role === "TENANT") query.tenancyId = viewer.tenancyId;
  else if (viewer) Object.assign(query, ownerFilter(viewer));
  if (filter.status) query.status = filter.status;
  return MaintenanceRequestModel.find(query).sort({ createdAt: -1 }).lean();
}

export async function getMaintenanceRequest(id: string, viewer?: MaintenanceViewer) {
  await connectDB();
  const doc = await MaintenanceRequestModel.findById(id).lean();
  if (!doc) throw new AppError("Request not found", 404, "NOT_FOUND");
  assertCanRead(viewer, doc);
  return doc;
}

/** Adds a reply; the other side (admins or the tenant) is notified. */
export async function addMaintenanceReply(actorId: string, id: string, input: unknown, viewer?: MaintenanceViewer) {
  const data = maintenanceReplySchema.parse(input);
  await connectDB();
  const doc = await MaintenanceRequestModel.findById(id);
  if (!doc) throw new AppError("Request not found", 404, "NOT_FOUND");
  assertCanRead(viewer, doc.toObject());

  const authorRole = (viewer?.role === "TENANT" ? "TENANT" : viewer?.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "ADMIN") as
    | "TENANT"
    | "ADMIN"
    | "SUPER_ADMIN";
  doc.replies.push({ authorId: actorId, authorRole, body: data.body, at: new Date() });
  await doc.save();
  await writeAudit({
    ownerId: doc.ownerId ? String(doc.ownerId) : undefined,
    actorId,
    action: "maintenance.reply",
    entityType: "MaintenanceRequest",
    entityId: String(doc._id),
    after: { authorRole },
  });
  if (authorRole === "TENANT") {
    await notifyAdmins({
      ownerId: doc.ownerId ? String(doc.ownerId) : undefined,
      type: "MAINTENANCE_REPLY",
      title: `Tenant replied: ${doc.title}`,
      body: data.body,
      link: `/admin/maintenance/${String(doc._id)}`,
      tenantScopeId: String(doc.tenancyId),
    });
  } else {
    await notifyUsers({
      userIds: [String(doc.createdBy)],
      type: "MAINTENANCE_REPLY",
      title: `Building management replied: ${doc.title}`,
      body: data.body,
      link: `/portal/maintenance/${String(doc._id)}`,
      ownerId: doc.ownerId ? String(doc.ownerId) : undefined,
      tenantScopeId: String(doc.tenancyId),
    });
  }
  return doc.toObject();
}

/** Admin-only forward-only status flow: PENDING → APPROVED → ONGOING → COMPLETED. */
export async function updateMaintenanceStatus(actorId: string, id: string, status: string, viewer?: MaintenanceViewer) {
  if (viewer?.role === "TENANT") throw new AppError("Forbidden", 403, "FORBIDDEN");
  const data = maintenanceStatusSchema.parse({ status });
  await connectDB();
  const doc = await MaintenanceRequestModel.findById(id);
  if (!doc) throw new AppError("Request not found", 404, "NOT_FOUND");
  if (viewer) assertOwner(viewer, doc.ownerId);

  const from = MAINTENANCE_STATUSES.indexOf(doc.status as MaintenanceStatus);
  const to = MAINTENANCE_STATUSES.indexOf(data.status);
  if (to !== from + 1) {
    throw new AppError(`Status can only move from ${doc.status} to the next step`, 409, "INVALID_TRANSITION");
  }
  const previous = doc.status as MaintenanceStatus;
  doc.status = data.status;
  if (data.status === "APPROVED" && !doc.acknowledgedAt) {
    doc.acknowledgedAt = new Date();
    doc.acknowledgedBy = actorId;
  }
  if (data.status === "COMPLETED") doc.completedAt = new Date();
  await doc.save();
  await writeAudit({
    ownerId: doc.ownerId ? String(doc.ownerId) : undefined,
    actorId,
    action: "maintenance.status",
    entityType: "MaintenanceRequest",
    entityId: String(doc._id),
    before: { status: previous },
    after: { status: data.status },
  });
  await notifyUsers({
    userIds: [String(doc.createdBy)],
    type: "MAINTENANCE_STATUS",
    title: `Maintenance request ${data.status.toLowerCase()}: ${doc.title}`,
    body: doc.description,
    link: `/portal/maintenance/${String(doc._id)}`,
    ownerId: doc.ownerId ? String(doc.ownerId) : undefined,
    tenantScopeId: String(doc.tenancyId),
  });
  return doc.toObject();
}
