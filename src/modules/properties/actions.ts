"use server";

import { revalidatePath } from "next/cache";
import { connectDB } from "@/lib/db";
import { actionError, ok } from "@/lib/errors";
import { getSession } from "@/lib/session";
import { requireAdmin } from "@/lib/rbac";
import { buildingSchema, floorSchema, apartmentSchema, bulkGenerateSchema } from "./schema";
import * as repo from "./repository";
import { slugUnit } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { writeAudit } from "@/modules/audit/service";

export async function createBuildingAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getSession();
    requireAdmin(session);
    const data = buildingSchema.parse({
      name: formData.get("name"),
      address: formData.get("address") || "",
      notes: formData.get("notes") || "",
    });
    const doc = await repo.createBuilding(data);
    await writeAudit({ actorId: session.sub, action: "building.create", entityType: "Building", entityId: String(doc._id), after: data });
    revalidatePath("/admin/properties");
    return ok({ id: String(doc._id) }, "Building created");
  } catch (err) {
    return actionError(err);
  }
}

export async function createFloorAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getSession();
    requireAdmin(session);
    const data = floorSchema.parse({
      buildingId: formData.get("buildingId"),
      label: formData.get("label"),
      order: formData.get("order") || 0,
    });
    const doc = await repo.createFloor(data);
    await writeAudit({ actorId: session.sub, action: "floor.create", entityType: "Floor", entityId: String(doc._id), after: data });
    revalidatePath("/admin/properties");
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ id: String(doc._id) }, "Floor created");
  } catch (err) {
    return actionError(err);
  }
}

export async function createApartmentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getSession();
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
    const doc = await repo.createApartment({ ...data, defaultRent: toMinor(Number(data.defaultRent)) });
    await writeAudit({ actorId: session.sub, action: "apartment.create", entityType: "Apartment", entityId: String(doc._id), after: { ...data } });
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ id: String(doc._id) }, "Apartment created");
  } catch (err) {
    return actionError(err);
  }
}

export async function bulkGenerateApartmentsAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getSession();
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
    await connectDB();
    const { BuildingModel, FloorModel } = await import("./model");
    const [building, floor] = await Promise.all([
      BuildingModel.findById(data.buildingId).lean(),
      FloorModel.findById(data.floorId).lean(),
    ]);
    if (!building || !floor) return { ok: false as const, error: "Building or floor not found", code: "NOT_FOUND" };

    const docs = [] as any[];
    for (let i = 0; i < data.count; i++) {
      const n = data.startNumber + i;
      docs.push({
        buildingId: data.buildingId,
        floorId: data.floorId,
        unitCode: slugUnit(String((building as any).name), String((floor as any).label), n),
        bedrooms: data.bedrooms,
        bathrooms: data.bathrooms,
        defaultRent: toMinor(Number(data.defaultRent)),
        status: "VACANT",
      });
    }
    // insertMany with ordered:false allows skipping duplicates; simpler to pre-check
    const { ApartmentModel } = await import("./model");
    let created = 0;
    for (const doc of docs) {
      try {
        await ApartmentModel.create(doc);
        created++;
      } catch {
        // skip duplicates (unique index)
      }
    }
    await writeAudit({ actorId: session.sub, action: "apartment.bulk_generate", entityType: "Floor", entityId: data.floorId, after: { count: data.count, created } });
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ created }, `Generated ${created} apartments`);
  } catch (err) {
    return actionError(err);
  }
}
