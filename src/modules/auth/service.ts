import { connectDB } from "@/lib/db";
import { AppError, unauthorized } from "@/lib/errors";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { verifyPassword, hashPassword } from "@/lib/password";
import { createSessionToken, type SessionPayload } from "@/lib/session";
import { UserModel } from "./model";
import { loginSchema, changePasswordSchema } from "./schema";

export async function authenticate(input: unknown) {
  const data = loginSchema.parse(input);
  const limitKey = `login:${data.phone.trim()}`;
  if (!rateLimit(limitKey, 5, 15 * 60 * 1000, 30 * 60 * 1000).allowed) {
    throw new AppError("Too many login attempts. Try again later.", 429, "RATE_LIMITED");
  }
  await connectDB();
  const user = await UserModel.findOne({ phone: data.phone.trim() });
  if (!user || !user.isActive) throw new AppError("Invalid phone or password", 401, "INVALID_CREDENTIALS");
  const ok = await verifyPassword(data.password, user.passwordHash);
  if (!ok) throw new AppError("Invalid phone or password", 401, "INVALID_CREDENTIALS");

  user.lastLoginAt = new Date();
  await user.save();
  resetRateLimit(limitKey);

  const payload: SessionPayload = {
    sub: String(user._id),
    role: user.role,
    name: user.name,
    phone: user.phone,
    tokenVersion: user.tokenVersion ?? 0,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: !!user.mustChangePassword,
  };
  const token = await createSessionToken(payload);
  return { token, payload };
}

export async function changePassword(userId: string, tokenVersion: number, input: unknown) {
  const data = changePasswordSchema.parse(input);
  await connectDB();
  const user = await UserModel.findById(userId);
  if (!user || !user.isActive) unauthorized();
  if ((user.tokenVersion ?? 0) !== tokenVersion) unauthorized("Session expired");
  const ok = await verifyPassword(data.currentPassword, user.passwordHash);
  if (!ok) throw new AppError("Current password is incorrect", 400, "BAD_PASSWORD");
  user.passwordHash = await hashPassword(data.newPassword);
  user.mustChangePassword = false;
  user.tokenVersion = (user.tokenVersion ?? 0) + 1; // invalidate other sessions
  await user.save();

  const payload: SessionPayload = {
    sub: String(user._id),
    role: user.role,
    name: user.name,
    phone: user.phone,
    tokenVersion: user.tokenVersion,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: false,
  };
  const token = await createSessionToken(payload);
  return { token, payload };
}

export async function getFreshSessionPayload(userId: string) {
  await connectDB();
  const user = await UserModel.findById(userId).lean();
  if (!user || !user.isActive) return null;
  const payload: SessionPayload = {
    sub: String(user._id),
    role: user.role,
    name: user.name,
    phone: user.phone,
    tokenVersion: user.tokenVersion ?? 0,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: !!user.mustChangePassword,
  };
  return payload;
}
