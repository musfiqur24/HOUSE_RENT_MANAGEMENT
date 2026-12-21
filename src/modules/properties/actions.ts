"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { buildingSchema, floorSchema, apartmentSchema, bulkGenerateSchema } from "./schema";
import * as repo from "./repository";
import { slugUnit } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { writeAudit } from "@/modules/audit/service";
import { ApartmentModel } from "./model";

export async function createBuildingAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = buildingSchema.parse({
      name: formData.get("name"),
      address: formData.get("address") || "",
      notes: formData.get("notes") || "",
    });
    // Only the super admin may put a building into another admin's workspace.
    let ownerId: string | undefined;
    const requestedOwner = String(formData.get("ownerId") || "");
    if (session.role === "SUPER_ADMIN" && requestedOwner) {
      const { UserModel } = await import("@/modules/auth/model");
      const owner = await UserModel.findOne({ _id: requestedOwner, role: { $in: ["ADMIN", "SUPER_ADMIN"] } }).select("_id").lean();
      if (!owner) return { ok: false as const, error: "Selected admin not found", code: "NOT_FOUND" };
      ownerId = String(owner._id);
    }
    const doc = await repo.createBuilding(session, data, ownerId);
    await writeAudit({ ownerId: String(doc.ownerId), actorId: session.sub, action: "building.create", entityType: "Building", entityId: String(doc._id), after: data });
    revalidatePath("/admin/properties");
    return ok({ id: String(doc._id) }, "Building created");
  } catch (err) {
    return actionError(err);
  }
}

export async function createFloorAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = floorSchema.parse({
      buildingId: formData.get("buildingId"),
      label: formData.get("label"),
      order: formData.get("order") || 0,
    });
    const doc = await repo.createFloor(session, data);
    await writeAudit({ ownerId: String(doc.ownerId), actorId: session.sub, action: "floor.create", entityType: "Floor", entityId: String(doc._id), after: data });
    revalidatePath("/admin/properties");
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ id: String(doc._id) }, "Floor created");
  } catch (err) {
    return actionError(err);
  }
}

export async function createApartmentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const raw = {
      buildingId: formData.get("buildingId"),
      floorId: formData.get("floorId"),
      unitCode: formData.get("unitCode"),
      bedrooms: formData.get("bedrooms") || 1,
      bathrooms: formData.get("bathrooms") || 1,
      sizeSqft: formData.get("sizeSqft") || undefined,
      defaultRent: formData.get("defaultRent") || 0,
      notes: formData.get("notes") || "",
    };
    const data = apartmentSchema.parse(raw);
    const floor = await repo.getFloor(data.floorId, session);
    if (!floor || String((floor as any).buildingId) !== data.buildingId) {
      return { ok: false as const, error: "Floor does not belong to this building", code: "BAD_REQUEST" };
    }
    const doc = await repo.createApartment(session, { ...data, defaultRent: toMinor(Number(data.defaultRent)) });
    await writeAudit({ ownerId: String(doc.ownerId), actorId: session.sub, action: "apartment.create", entityType: "Apartment", entityId: String(doc._id), after: { ...data } });
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ id: String(doc._id) }, "Apartment created");
  } catch (err) {
    return actionError(err);
  }
}

export async function bulkGenerateApartmentsAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = bulkGenerateSchema.parse({
      buildingId: formData.get("buildingId"),
      floorId: formData.get("floorId"),
      count: formData.get("count"),
      startNumber: formData.get("startNumber") || 1,
      defaultRent: formData.get("defaultRent") || 0,
      bedrooms: formData.get("bedrooms") || 1,
      bathrooms: formData.get("bathrooms") || 1,
    });
    const [building, floor] = await Promise.all([
      repo.getBuilding(data.buildingId, session),
      repo.getFloor(data.floorId, session),
    ]);
    if (!building || !floor || String((floor as any).buildingId) !== data.buildingId) {
      return { ok: false as const, error: "Building or floor not found", code: "NOT_FOUND" };
    }

    const docs = [] as any[];
    for (let i = 0; i < data.count; i++) {
      const n = data.startNumber + i;
      docs.push({
        ownerId: (building as any).ownerId,
        buildingId: data.buildingId,
        floorId: data.floorId,
        unitCode: slugUnit(String((building as any).name), String((floor as any).label), n),
        bedrooms: data.bedrooms,
        bathrooms: data.bathrooms,
        defaultRent: toMinor(Number(data.defaultRent)),
        status: "VACANT",
      });
    }
    let created = 0;
    for (const doc of docs) {
      try {
        await ApartmentModel.create(doc);
        created++;
      } catch {
        // skip duplicates (unique index)
      }
    }
    await writeAudit({ ownerId: String((building as any).ownerId), actorId: session.sub, action: "apartment.bulk_generate", entityType: "Floor", entityId: data.floorId, after: { count: data.count, created } });
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ created }, `Generated ${created} apartments`);
  } catch (err) {
    return actionError(err);
  }
}
