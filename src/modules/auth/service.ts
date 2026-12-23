import { connectDB } from "@/lib/db";
import { AppError, unauthorized } from "@/lib/errors";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { verifyPassword, hashPassword } from "@/lib/password";
import { createSessionToken, type SessionPayload } from "@/lib/session";
import { UserModel } from "./model";
import { loginSchema, changePasswordSchema, updateProfileSchema } from "./schema";
import { writeAudit } from "@/modules/audit/service";
import { ApartmentModel } from "@/modules/properties/model";
import { TenancyModel } from "@/modules/tenancies/model";

/**
 * A valid bcrypt hash used only to equalize timing when the phone number does
 * not exist, so login cannot be used to enumerate accounts.
 */
const DUMMY_PASSWORD_HASH = "$2b$12$qU3HLVIAtV9erhNpUzrbCuw6roDl5.0kmvPuiuLwwQIZHCozbh0Sa";

/**
 * Super admin signs in with email; admins and tenants with phone.
 * An email can never authenticate a non-super-admin account.
 */
async function findLoginUser(identifier: string) {
  const byPhone = await UserModel.findOne({ phone: identifier });
  if (byPhone) return byPhone;
  if (!identifier.includes("@")) return null;
  const byEmail = await UserModel.findOne({ email: identifier.toLowerCase() });
  return byEmail?.role === "SUPER_ADMIN" ? byEmail : null;
}

/**
 * Tenants can sign in with the apartment's fixed portal id (floor_unit code).
 * The id is not globally unique, so each matching apartment is checked against
 * the password and the first one with an active tenancy wins.
 */
async function findApartmentLogin(identifier: string, password: string) {
  const apartments: any[] = await ApartmentModel.find({ accessId: identifier, isArchived: { $ne: true } })
    .select("_id accessPasswordHash")
    .lean();
  let passwordOk = false;
  if (apartments.length === 0) {
    await verifyPassword(password, DUMMY_PASSWORD_HASH);
    return { user: null, passwordOk };
  }
  for (const apartment of apartments) {
    if (!apartment.accessPasswordHash) continue;
    if (!(await verifyPassword(password, apartment.accessPasswordHash))) continue;
    passwordOk = true;
    const tenancy: any = await TenancyModel.findOne({ apartmentId: apartment._id, status: "ACTIVE" }).select("userId").lean();
    if (!tenancy) continue;
    const user = await UserModel.findById(tenancy.userId);
    if (user) return { user, passwordOk };
  }
  return { user: null, passwordOk };
}

export async function authenticate(input: unknown) {
  const data = loginSchema.parse(input);
  const identifier = data.identifier.trim();
  const limitKey = `login:${identifier.toLowerCase()}`;
  if (!rateLimit(limitKey, 5, 15 * 60 * 1000, 30 * 60 * 1000).allowed) {
    throw new AppError("Too many login attempts. Try again later.", 429, "RATE_LIMITED");
  }
  await connectDB();
  const user = await findLoginUser(identifier);
  const apartmentLogin = user ? null : await findApartmentLogin(identifier, data.password);
  const account = user || apartmentLogin?.user;
  const passwordOk = user ? await verifyPassword(data.password, user.passwordHash) : !!apartmentLogin?.passwordOk;
  if (!account || !account.isActive || !passwordOk) {
    throw new AppError("Invalid email/phone/apartment ID or password", 401, "INVALID_CREDENTIALS");
  }

  // The apartment password is admin-managed, so it is never treated as temporary.
  if (!user) account.mustChangePassword = false;
  account.lastLoginAt = new Date();
  await account.save();
  resetRateLimit(limitKey);

  const payload: SessionPayload = {
    sub: String(account._id),
    role: account.role,
    name: account.name,
    phone: account.phone || "",
    tokenVersion: account.tokenVersion ?? 0,
    tenantProfileId: account.tenantProfileId ? String(account.tenantProfileId) : undefined,
    tenancyId: account.activeTenancyId ? String(account.activeTenancyId) : undefined,
    mustChangePassword: !!account.mustChangePassword,
  };
  const token = await createSessionToken(payload);
  return { token, payload, locale: account.locale === "bn" ? "bn" : "en" };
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
  await writeAudit({
    ownerId: user.role === "SUPER_ADMIN" ? undefined : String(user._id),
    actorId: userId,
    action: "auth.change_password",
    entityType: "User",
    entityId: String(user._id),
  });

  const payload: SessionPayload = {
    sub: String(user._id),
    role: user.role,
    name: user.name,
    phone: user.phone || "",
    tokenVersion: user.tokenVersion,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: false,
  };
  const token = await createSessionToken(payload);
  return { token, payload };
}

/** Updates the signed-in user's own profile (name/email, plus phone for admins). */
export async function updateProfile(userId: string, input: unknown) {
  const data = updateProfileSchema.parse(input);
  await connectDB();
  const user = await UserModel.findById(userId);
  if (!user || !user.isActive) unauthorized();

  const phone = data.phone?.trim() || undefined;
  const email = data.email?.trim().toLowerCase() || undefined;

  if (phone) {
    const duplicate = await UserModel.findOne({ phone, _id: { $ne: user._id } }).lean();
    if (duplicate) throw new AppError("That phone number is already in use", 409, "DUPLICATE_PHONE");
  }
  if (user.role !== "SUPER_ADMIN" && !phone && !user.phone) {
    throw new AppError("Phone number is required", 400, "PHONE_REQUIRED");
  }
  if (email && user.role === "SUPER_ADMIN") {
    const duplicate = await UserModel.findOne({ email, role: "SUPER_ADMIN", _id: { $ne: user._id } }).lean();
    if (duplicate) throw new AppError("That email is already in use", 409, "DUPLICATE_EMAIL");
  }

  user.name = data.name;
  user.email = email;
  if (user.role === "SUPER_ADMIN") {
    // Platform owner is identified by email; phone is optional.
    if (phone) user.phone = phone;
  } else {
    user.phone = phone || user.phone;
  }
  await user.save();

  await writeAudit({
    ownerId: user.role === "SUPER_ADMIN" ? undefined : String(user._id),
    actorId: userId,
    action: "profile.update",
    entityType: "User",
    entityId: String(user._id),
    after: { name: user.name, email: user.email },
  });
  return { id: String(user._id) };
}
