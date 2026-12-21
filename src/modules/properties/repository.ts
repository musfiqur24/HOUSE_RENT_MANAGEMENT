import { connectDB } from "@/lib/db";
import { ApartmentModel, BuildingModel, FloorModel } from "./model";

export async function listBuildings() {
  await connectDB();
  return BuildingModel.find({ isArchived: { $ne: true } }).sort({ createdAt: -1 }).lean();
}

export async function getBuilding(id: string) {
  await connectDB();
  return BuildingModel.findById(id).lean();
}

export async function createBuilding(data: { name: string; address?: string; notes?: string }) {
  await connectDB();
  return BuildingModel.create(data);
}

export async function listFloors(buildingId: string) {
  await connectDB();
  return FloorModel.find({ buildingId }).sort({ order: 1, label: 1 }).lean();
}

export async function createFloor(data: { buildingId: string; label: string; order: number }) {
  await connectDB();
  return FloorModel.create(data);
}

export async function listApartments(filter: { buildingId?: string; floorId?: string }) {
  await connectDB();
  const q: Record<string, unknown> = { isArchived: { $ne: true } };
  if (filter.buildingId) q.buildingId = filter.buildingId;
  if (filter.floorId) q.floorId = filter.floorId;
  return ApartmentModel.find(q).sort({ unitCode: 1 }).lean();
}

export async function createApartment(data: any) {
  await connectDB();
  return ApartmentModel.create(data);
}

export async function countApartments(buildingId: string) {
  await connectDB();
  return ApartmentModel.countDocuments({ buildingId, isArchived: { $ne: true } });
}

export async function countOccupied(buildingId: string) {
  await connectDB();
  return ApartmentModel.countDocuments({ buildingId, status: "OCCUPIED", isArchived: { $ne: true } });
}
