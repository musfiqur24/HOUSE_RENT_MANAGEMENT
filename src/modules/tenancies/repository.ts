import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { TenancyModel, TenantProfileModel } from "./model";
import { ApartmentModel } from "@/modules/properties/model";
import { UserModel } from "@/modules/auth/model";

export async function listTenantProfiles() {
  await connectDB();
  return TenantProfileModel.find().sort({ createdAt: -1 }).lean();
}

export async function getTenantProfile(id: string) {
  await connectDB();
  return TenantProfileModel.findById(id).lean();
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

export async function listTenancies(filter: Record<string, any> = {}) {
  await connectDB();
  return TenancyModel.find(filter).sort({ createdAt: -1 }).lean();
}

export async function getTenancy(id: string) {
  await connectDB();
  return TenancyModel.findById(id).lean();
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

export async function countActiveTenancies() {
  await connectDB();
  return TenancyModel.countDocuments({ status: "ACTIVE" });
}

export async function countEndedTenancies() {
  await connectDB();
  return TenancyModel.countDocuments({ status: "ENDED" });
}
