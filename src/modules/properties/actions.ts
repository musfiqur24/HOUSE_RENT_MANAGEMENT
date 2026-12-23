"use server";

import { revalidatePath } from "next/cache";
import { actionError, ok } from "@/lib/errors";
import { getCurrentUser } from "@/lib/current-user";
import { requireAdmin } from "@/lib/rbac";
import { buildingSchema, floorSchema, apartmentSchema, apartmentUpdateSchema, apartmentAccessSchema, bulkGenerateSchema } from "./schema";
import * as repo from "./repository";
import { isObjectId, randomPassword, slugUnit } from "@/lib/utils";
import { toMinor } from "@/lib/money";
import { writeAudit } from "@/modules/audit/service";
import { hashPassword } from "@/lib/password";
import { encryptSecret } from "@/lib/secrets";
import { ApartmentModel } from "./model";

type ChargeEntry = { key: string; name: string; type: "FIXED" | "VARIABLE"; amount: number };

/** Recurring charges submitted by the apartment forms (amounts in minor units). */
function parseCharges(formData: FormData): ChargeEntry[] {
  return formData
    .getAll("chargeKey")
    .map(String)
    .map((key) => ({
      key,
      name: String(formData.get(`chargeName_${key}`) || key),
      type: formData.get(`chargeKind_${key}`) === "VARIABLE" ? ("VARIABLE" as const) : ("FIXED" as const),
      amount: toMinor(Number(formData.get(`chargeAmount_${key}`) || 0)),
    }));
}

function houseRentOf(charges: ChargeEntry[]) {
  return charges.find((charge) => charge.key === "HOUSE_RENT")?.amount || 0;
}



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
      apartmentCount: formData.get("apartmentCount") || 0,
    });
    const { apartmentCount, ...floorData } = data;
    // The count is the floor's capacity; apartments are added (and checked) separately.
    const doc = await repo.createFloor(session, { ...floorData, apartmentCapacity: apartmentCount });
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
      diningRooms: formData.get("diningRooms") || 0,
      drawingRooms: formData.get("drawingRooms") || 0,
      barandas: formData.get("barandas") || 0,
      kitchens: formData.get("kitchens") || 0,
      sizeSqft: formData.get("sizeSqft") || undefined,
      notes: formData.get("notes") || "",
    };
    const data = apartmentSchema.parse(raw);
    const floor = await repo.getFloor(data.floorId, session);
    if (!floor || String((floor as any).buildingId) !== data.buildingId) {
      return { ok: false as const, error: "Floor does not belong to this building", code: "BAD_REQUEST" };
    }
    const capacity = (floor as any).apartmentCapacity;
    if (typeof capacity === "number" && capacity > 0) {
      const count = await ApartmentModel.countDocuments({ floorId: data.floorId, isArchived: { $ne: true } });
      if (count >= capacity) {
        return { ok: false as const, error: `This floor is full (${capacity} apartments). Raise the floor capacity to add more.`, code: "FLOOR_FULL" };
      }
    }
    const charges = parseCharges(formData);
    const accessId = `${(floor as any).label}_${data.unitCode}`;
    const accessPassword = randomPassword(12);
    const doc = await repo.createApartment(session, {
      ...data,
      defaultRent: houseRentOf(charges),
      chargeTemplate: charges,
      accessId,
      accessPasswordHash: await hashPassword(accessPassword),
      accessPasswordEnc: encryptSecret(accessPassword),
      accessUpdatedAt: new Date(),
    });
    await writeAudit({ ownerId: String(doc.ownerId), actorId: session.sub, action: "apartment.create", entityType: "Apartment", entityId: String(doc._id), after: { ...data, accessId, defaultRent: houseRentOf(charges) } });
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok({ id: String(doc._id), accessId, accessPassword }, "Apartment created");
  } catch (err) {
    return actionError(err);
  }
}

/** Updates an apartment's rent and room counts. Rent changes are written to the audit log. */
export async function updateApartmentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const apartmentId = String(formData.get("apartmentId"));
    if (!isObjectId(apartmentId)) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    const data = apartmentUpdateSchema.parse({
      bedrooms: formData.get("bedrooms") || 1,
      bathrooms: formData.get("bathrooms") || 1,
      diningRooms: formData.get("diningRooms") || 0,
      drawingRooms: formData.get("drawingRooms") || 0,
      barandas: formData.get("barandas") || 0,
      kitchens: formData.get("kitchens") || 0,
    });
    const charges = parseCharges(formData);
    const { ownerFilter } = await import("@/lib/access");
    const apartment: any = await ApartmentModel.findOne({ _id: apartmentId, ...ownerFilter(session) }).lean();
    if (!apartment) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    const beforeRent = Number(apartment.defaultRent || 0);
    const nextRent = houseRentOf(charges);
    await ApartmentModel.updateOne({ _id: apartmentId }, { $set: { ...data, defaultRent: nextRent, chargeTemplate: charges } });
    if (nextRent !== beforeRent) {
      await writeAudit({
        ownerId: String(apartment.ownerId),
        actorId: session.sub,
        action: "apartment.rent_update",
        entityType: "Apartment",
        entityId: apartmentId,
        before: { defaultRent: beforeRent, unitCode: apartment.unitCode },
        after: { defaultRent: nextRent, unitCode: apartment.unitCode },
      });
    }
    revalidatePath(`/admin/apartments/${apartmentId}`);
    revalidatePath("/admin/audit-log");
    return ok(undefined, nextRent !== beforeRent ? "Rent updated" : "Apartment updated");
  } catch (err) {
    return actionError(err);
  }
}

/** Changes the portal login password of one apartment. The login id is fixed. */
export async function updateApartmentAccessAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const apartmentId = String(formData.get("apartmentId"));
    if (!isObjectId(apartmentId)) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    const data = apartmentAccessSchema.parse({ password: formData.get("password") || "" });
    const { ownerFilter } = await import("@/lib/access");
    const apartment: any = await ApartmentModel.findOne({ _id: apartmentId, ...ownerFilter(session) }).lean();
    if (!apartment) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    await ApartmentModel.updateOne(
      { _id: apartmentId },
      { $set: { accessPasswordHash: await hashPassword(data.password), accessPasswordEnc: encryptSecret(data.password), accessUpdatedAt: new Date() } }
    );
    await writeAudit({
      ownerId: String(apartment.ownerId),
      actorId: session.sub,
      action: "apartment.update_login",
      entityType: "Apartment",
      entityId: apartmentId,
      before: { accessId: apartment.accessId },
      after: { accessId: apartment.accessId, passwordChanged: true },
    });
    revalidatePath(`/admin/apartments/${apartmentId}`);
    return ok(undefined, "Portal password updated");
  } catch (err) {
    return actionError(err);
  }
}

/** Marks an apartment active (available) or inactive (under construction/maintenance). */
export async function setApartmentActiveAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const apartmentId = String(formData.get("apartmentId"));
    const active = String(formData.get("active")) === "true";
    if (!isObjectId(apartmentId)) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    const { ownerFilter } = await import("@/lib/access");
    const apartment: any = await ApartmentModel.findOne({ _id: apartmentId, ...ownerFilter(session) }).lean();
    if (!apartment) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    if (!active && apartment.status === "OCCUPIED") {
      return { ok: false as const, error: "This apartment is occupied. End the tenancy before marking it inactive.", code: "OCCUPIED" };
    }
    const status = active ? "VACANT" : "MAINTENANCE";
    await ApartmentModel.updateOne({ _id: apartmentId }, { $set: { status } });
    await writeAudit({ ownerId: String(apartment.ownerId), actorId: session.sub, action: active ? "apartment.activate" : "apartment.deactivate", entityType: "Apartment", entityId: apartmentId, before: { status: apartment.status }, after: { status } });
    revalidatePath(`/admin/properties/${String(apartment.buildingId)}`);
    revalidatePath("/admin/apartments");
    return ok(undefined, active ? "Apartment marked active" : "Apartment marked inactive");
  } catch (err) {
    return actionError(err);
  }
}

/** Archives an apartment (soft delete). Refused while a tenant is active. */
export async function archiveApartmentAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const apartmentId = String(formData.get("apartmentId"));
    if (!isObjectId(apartmentId)) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    const { ownerFilter } = await import("@/lib/access");
    const apartment: any = await ApartmentModel.findOne({ _id: apartmentId, ...ownerFilter(session) }).lean();
    if (!apartment) return { ok: false as const, error: "Apartment not found", code: "NOT_FOUND" };
    const { TenancyModel } = await import("@/modules/tenancies/model");
    const active = await TenancyModel.countDocuments({ apartmentId, status: "ACTIVE" });
    if (active > 0) {
      return { ok: false as const, error: "This apartment has an active tenant. End the tenancy first.", code: "HAS_TENANT" };
    }
    await ApartmentModel.updateOne({ _id: apartmentId }, { $set: { isArchived: true } });
    await writeAudit({ ownerId: String(apartment.ownerId), actorId: session.sub, action: "apartment.archive", entityType: "Apartment", entityId: apartmentId });
    revalidatePath(`/admin/properties/${String(apartment.buildingId)}`);
    revalidatePath("/admin/apartments");
    return ok(undefined, "Apartment deleted");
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
    const capacity = (floor as any).apartmentCapacity;
    if (typeof capacity === "number" && capacity > 0) {
      const current = await ApartmentModel.countDocuments({ floorId: data.floorId, isArchived: { $ne: true } });
      if (current + data.count > capacity) {
        return { ok: false as const, error: `This floor allows at most ${capacity} apartments (currently ${current}).`, code: "FLOOR_FULL" };
      }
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

/** Renames or re-addresses a building (owner-scoped). */
export async function updateBuildingAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = buildingSchema.parse({
      name: formData.get("name"),
      address: formData.get("address") || "",
      notes: formData.get("notes") || "",
    });
    const { BuildingModel } = await import("./model");
    const { ownerFilter } = await import("@/lib/access");
    const building = await BuildingModel.findOneAndUpdate(
      { _id: String(formData.get("buildingId")), ...ownerFilter(session) },
      { $set: data },
      { returnDocument: "after" }
    ).lean();
    if (!building) return { ok: false as const, error: "Building not found", code: "NOT_FOUND" };
    await writeAudit({ ownerId: String((building as any).ownerId), actorId: session.sub, action: "building.update", entityType: "Building", entityId: String((building as any)._id), after: data });
    revalidatePath("/admin/properties");
    revalidatePath(`/admin/properties/${String((building as any)._id)}`);
    return ok(undefined, "Building updated");
  } catch (err) {
    return actionError(err);
  }
}

/** Renames or re-orders a floor and reconciles its apartment count (owner-scoped). */
export async function updateFloorAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const data = floorSchema.parse({
      buildingId: formData.get("buildingId"),
      label: formData.get("label"),
      order: formData.get("order") || 0,
      apartmentCount: formData.get("apartmentCount") || 0,
    });
    const { apartmentCount, ...floorData } = data;
    const floorId = String(formData.get("floorId"));
    const { FloorModel } = await import("./model");
    const { ownerFilter } = await import("@/lib/access");
    const floor = await FloorModel.findOne({ _id: floorId, ...ownerFilter(session) }).lean();
    if (!floor) return { ok: false as const, error: "Floor not found", code: "NOT_FOUND" };
    const duplicate = await FloorModel.findOne({ _id: { $ne: floorId }, buildingId: data.buildingId, label: data.label }).lean();
    if (duplicate) return { ok: false as const, error: "A floor with this label already exists", code: "DUPLICATE" };

    const current = await ApartmentModel.countDocuments({ floorId, isArchived: { $ne: true } });
    if (apartmentCount > 0 && apartmentCount < current) {
      return {
        ok: false as const,
        error: `This floor already has ${current} apartment(s). The maximum cannot be lower than that.`,
        code: "CAPACITY_TOO_LOW",
      };
    }

    await FloorModel.updateOne({ _id: floorId }, { $set: { label: floorData.label, order: floorData.order, apartmentCapacity: apartmentCount } });

    await writeAudit({ ownerId: String((floor as any).ownerId), actorId: session.sub, action: "floor.update", entityType: "Floor", entityId: floorId, after: { ...floorData, apartmentCount } });
    revalidatePath(`/admin/properties/${data.buildingId}`);
    return ok(undefined, "Floor updated");
  } catch (err) {
    return actionError(err);
  }
}

/** Archives a floor (soft delete). Refused while it still has apartments. */
export async function archiveFloorAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const { FloorModel } = await import("./model");
    const { ownerFilter } = await import("@/lib/access");
    const id = String(formData.get("floorId"));
    const buildingId = String(formData.get("buildingId"));
    const floor = await FloorModel.findOne({ _id: id, ...ownerFilter(session) }).lean();
    if (!floor) return { ok: false as const, error: "Floor not found", code: "NOT_FOUND" };
    const units = await ApartmentModel.countDocuments({ floorId: id, isArchived: { $ne: true } });
    if (units > 0) {
      return { ok: false as const, error: `This floor still has ${units} apartment(s). Remove or archive them first.`, code: "HAS_APARTMENTS" };
    }
    await FloorModel.updateOne({ _id: id }, { $set: { isArchived: true } }, { strict: false });
    await writeAudit({ ownerId: String((floor as any).ownerId), actorId: session.sub, action: "floor.archive", entityType: "Floor", entityId: id });
    revalidatePath(`/admin/properties/${buildingId}`);
    return ok(undefined, "Floor deleted");
  } catch (err) {
    return actionError(err);
  }
}

/** Archives a building (soft delete). Refused while it still has apartments. */
export async function archiveBuildingAction(_prev: unknown, formData: FormData) {
  try {
    const session = await getCurrentUser();
    requireAdmin(session);
    const { BuildingModel } = await import("./model");
    const { ownerFilter } = await import("@/lib/access");
    const id = String(formData.get("buildingId"));
    const building = await BuildingModel.findOne({ _id: id, ...ownerFilter(session) }).lean();
    if (!building) return { ok: false as const, error: "Building not found", code: "NOT_FOUND" };
    const units = await ApartmentModel.countDocuments({ buildingId: id, isArchived: { $ne: true } });
    if (units > 0) {
      return { ok: false as const, error: `This building still has ${units} apartment(s). Remove or archive them first.`, code: "HAS_APARTMENTS" };
    }
    await BuildingModel.updateOne({ _id: id }, { $set: { isArchived: true } });
    await writeAudit({ ownerId: String((building as any).ownerId), actorId: session.sub, action: "building.archive", entityType: "Building", entityId: id });
    revalidatePath("/admin/properties");
    return ok(undefined, "Building deleted");
  } catch (err) {
    return actionError(err);
  }
}
