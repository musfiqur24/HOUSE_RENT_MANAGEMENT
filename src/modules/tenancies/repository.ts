import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { ownerFilter, type Viewer } from "@/lib/access";
import { TenancyModel, TenantProfileModel } from "./model";
import { ApartmentModel } from "@/modules/properties/model";
import { UserModel } from "@/modules/auth/model";

export async function listTenantProfiles(viewer?: Viewer) {
  await connectDB();
  return TenantProfileModel.find(viewer ? ownerFilter(viewer) : {}).sort({ createdAt: -1 }).lean();
}

export async function getTenantProfile(id: string, viewer?: Viewer) {
  await connectDB();
  return TenantProfileModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

export async function createTenantProfile(data: any, session?: ClientSession) {
  await connectDB();
  if (session) return (await TenantProfileModel.create([data], { session }))[0];
  return TenantProfileModel.create(data);
}

export async function findTenantProfileByPhone(phone: string) {
  await connectDB();
  return TenantProfileModel.findOne({ phone: phone.trim() }).lean();
}

export async function listTenancies(filter: Record<string, any> = {}, viewer?: Viewer) {
  await connectDB();
  return TenancyModel.find({ ...filter, ...(viewer ? ownerFilter(viewer) : {}) }).sort({ createdAt: -1 }).lean();
}

export async function getTenancy(id: string, viewer?: Viewer) {
  await connectDB();
  return TenancyModel.findOne({ _id: id, ...(viewer ? ownerFilter(viewer) : {}) }).lean();
}

export async function getActiveTenancyForApartment(apartmentId: string) {
  await connectDB();
  return TenancyModel.findOne({ apartmentId, status: "ACTIVE" }).lean();
}

export async function getActiveTenancyForUser(userId: string) {
  await connectDB();
  return TenancyModel.findOne({ userId, status: "ACTIVE" }).lean();
}

export async function listApartmentHistory(apartmentId: string) {
  await connectDB();
  return TenancyModel.find({ apartmentId }).sort({ startDate: -1 }).lean();
}

export async function setApartmentStatus(apartmentId: string, status: string, session?: ClientSession) {
  await connectDB();
  return ApartmentModel.findByIdAndUpdate(apartmentId, { status }, { new: true, session }).lean();
}

export async function setUserActiveTenancy(userId: string, tenancyId: string | null, isActive: boolean, session?: ClientSession) {
  await connectDB();
  return UserModel.findByIdAndUpdate(
    userId,
    { activeTenancyId: tenancyId, isActive, $inc: { tokenVersion: 1 } },
    { new: true, session }
  ).lean();
}

export async function countActiveTenancies(viewer?: Viewer) {
  await connectDB();
  return TenancyModel.countDocuments({ status: "ACTIVE", ...(viewer ? ownerFilter(viewer) : {}) });
}

export async function countEndedTenancies(viewer?: Viewer) {
  await connectDB();
  return TenancyModel.countDocuments({ status: "ENDED", ...(viewer ? ownerFilter(viewer) : {}) });
}
