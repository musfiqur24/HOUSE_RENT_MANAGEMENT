import { connectDB } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { ownerFilter, type Viewer } from "@/lib/access";
import { ApartmentModel, BuildingModel, FloorModel } from "./model";

/**
 * Properties are owned by an admin. Every admin-facing caller passes the
 * viewer so queries are scoped to that admin's workspace; the super admin sees
 * everything. Internal/tenant callers may omit the viewer because access has
 * already been resolved through the tenant's tenancy.
 */

export async function listBuildings(viewer?: Viewer) {
  await connectDB();
  return BuildingModel.find({ isArchived: { $ne: true }, ...(viewer ? ownerFilter(viewer) : {}) })
    .sort({ createdAt: -1 })
    .lean();
}

export async function getBuilding(id: string, viewer?: Viewer) {
  await connectDB();
  return BuildingModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

export async function getBuildingOrThrow(id: string, viewer?: Viewer) {
  const building = await getBuilding(id, viewer);
  if (!building) notFound("Building not found");
  return building;
}

export async function createBuilding(viewer: Viewer, data: { name: string; address?: string; notes?: string }, ownerId?: string) {
  await connectDB();
  return BuildingModel.create({ ...data, ownerId: ownerId || viewer.sub });
}

export async function listFloors(buildingId: string, viewer?: Viewer) {
  await connectDB();
  return FloorModel.find({ buildingId, isArchived: { $ne: true }, ...(viewer ? ownerFilter(viewer) : {}) }).sort({ order: 1, label: 1 }).lean();
}

export async function createFloor(viewer: Viewer, data: { buildingId: string; label: string; order: number; apartmentCapacity?: number }) {
  await connectDB();
  const building = await getBuildingOrThrow(data.buildingId, viewer);
  // The (buildingId, label) index is unique: re-adding a deleted label restores that floor.
  const existing = await FloorModel.findOne({ buildingId: data.buildingId, label: data.label });
  if (existing) {
    if (!(existing as any).isArchived) throw new AppError("A floor with this label already exists", 409, "DUPLICATE");
    existing.set({ ...data, ownerId: building.ownerId, isArchived: false });
    await existing.save();
    return existing;
  }
  return FloorModel.create({ ...data, ownerId: building.ownerId });
}

export async function getFloor(id: string, viewer?: Viewer) {
  await connectDB();
  return FloorModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

export async function listApartments(filter: { buildingId?: string; floorId?: string }, viewer?: Viewer) {
  await connectDB();
  const q: Record<string, unknown> = { isArchived: { $ne: true }, ...(viewer ? ownerFilter(viewer) : {}) };
  if (filter.buildingId) q.buildingId = filter.buildingId;
  if (filter.floorId) q.floorId = filter.floorId;
  return ApartmentModel.find(q).sort({ unitCode: 1 }).lean();
}

export async function getApartment(id: string, viewer?: Viewer) {
  await connectDB();
  return ApartmentModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

export async function createApartment(viewer: Viewer, data: any) {
  await connectDB();
  const building = await getBuildingOrThrow(String(data.buildingId), viewer);
  return ApartmentModel.create({ ...data, ownerId: building.ownerId });
}

export async function countApartments(buildingId: string, viewer?: Viewer) {
  await connectDB();
  return ApartmentModel.countDocuments({ buildingId, isArchived: { $ne: true }, ...(viewer ? ownerFilter(viewer) : {}) });
}

export async function countOccupied(buildingId: string, viewer?: Viewer) {
  await connectDB();
  return ApartmentModel.countDocuments({ buildingId, status: "OCCUPIED", isArchived: { $ne: true }, ...(viewer ? ownerFilter(viewer) : {}) });
}
