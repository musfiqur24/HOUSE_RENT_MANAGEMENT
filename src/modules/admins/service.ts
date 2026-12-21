import { connectDB } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { hashPassword } from "@/lib/password";
import { UserModel } from "@/modules/auth/model";
import { writeAudit } from "@/modules/audit/service";
import { createAdminSchema, resetAdminPasswordSchema, adminStatusSchema } from "./schema";

/** All admin workspaces, newest first. Password hashes never leave the service. */
export async function listAdmins() {
  await connectDB();
  return UserModel.find({ role: "ADMIN" })
    .select("name phone email isActive lastLoginAt createdAt")
    .sort({ createdAt: -1 })
    .lean();
}

/** Creates an admin workspace. Only the super admin can reach this through the action layer. */
export async function createAdmin(actorId: string, input: unknown) {
  const data = createAdminSchema.parse(input);
  await connectDB();
  const existing = await UserModel.findOne({ phone: data.phone }).lean();
  if (existing) throw new AppError("That phone number is already registered", 409, "DUPLICATE_PHONE");

  const admin = await UserModel.create({
    role: "ADMIN",
    name: data.name,
    phone: data.phone,
    email: data.email || undefined,
    passwordHash: await hashPassword(data.password),
    mustChangePassword: true,
    isActive: true,
    tokenVersion: 0,
    createdBy: actorId,
  });

  await writeAudit({
    actorId,
    action: "admin.create",
    entityType: "User",
    entityId: String(admin._id),
    after: { name: data.name, phone: data.phone },
  });
  return { id: String(admin._id) };
}

/** Enables/disables an admin and forces existing sessions to be revalidated. */
export async function setAdminActive(actorId: string, input: unknown) {
  const data = adminStatusSchema.parse(input);
  await connectDB();
  const admin = await UserModel.findOne({ _id: data.adminId, role: "ADMIN" });
  if (!admin) notFound("Admin not found");
  const isActive = data.isActive === "true";
  admin.isActive = isActive;
  admin.tokenVersion = (admin.tokenVersion ?? 0) + 1; // revoke current sessions
  await admin.save();
  await writeAudit({
    actorId,
    action: isActive ? "admin.activate" : "admin.deactivate",
    entityType: "User",
    entityId: String(admin._id),
    after: { isActive },
  });
  return { id: String(admin._id), isActive };
}

/** Super admin sets a temporary password; the admin must change it at next login. */
export async function resetAdminPassword(actorId: string, input: unknown) {
  const data = resetAdminPasswordSchema.parse(input);
  await connectDB();
  const admin = await UserModel.findOne({ _id: data.adminId, role: "ADMIN" });
  if (!admin) notFound("Admin not found");
  admin.passwordHash = await hashPassword(data.password);
  admin.mustChangePassword = true;
  admin.tokenVersion = (admin.tokenVersion ?? 0) + 1;
  await admin.save();
  await writeAudit({
    actorId,
    action: "admin.reset_password",
    entityType: "User",
    entityId: String(admin._id),
  });
  return { id: String(admin._id) };
}
