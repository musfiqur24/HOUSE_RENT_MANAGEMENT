import { connectDB } from "@/lib/db";
import { UserModel } from "./model";

export async function findUserByPhone(phone: string) {
  await connectDB();
  return UserModel.findOne({ phone: phone.trim() }).lean();
}

export async function findUserById(id: string) {
  await connectDB();
  return UserModel.findById(id).lean();
}

export async function updateUserById(id: string, update: Record<string, unknown>) {
  await connectDB();
  return UserModel.findByIdAndUpdate(id, update, { new: true }).lean();
}

export async function bumpTokenVersion(id: string) {
  await connectDB();
  return UserModel.findByIdAndUpdate(id, { $inc: { tokenVersion: 1 } }, { new: true }).lean();
}
