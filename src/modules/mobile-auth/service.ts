import { createHash, randomBytes } from "crypto";
import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { authenticate, changePassword } from "@/modules/auth/service";
import { UserModel } from "@/modules/auth/model";
import {
  MOBILE_ACCESS_TTL_SECONDS,
  signMobileAccessToken,
  verifyMobileAccessToken,
  type SessionPayload,
  type SessionRole,
} from "@/lib/auth-token";
import { runInTransaction } from "@/lib/transaction";
import { writeAudit } from "@/modules/audit/service";
import { DeviceModel, MobileRefreshTokenModel } from "./model";
import { mobileChangePasswordSchema, mobileDeviceSchema, mobileLoginSchema, mobileLogoutSchema, mobileRefreshSchema } from "./schema";

const REFRESH_TTL_MS = 30 * 86_400_000;

const sessionOptions = (session?: ClientSession) => (session ? { session } : {});

export function hashRefreshToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function newRefreshToken() {
  return randomBytes(48).toString("base64url");
}

function toPayload(user: any): SessionPayload {
  return {
    sub: String(user._id),
    role: user.role,
    name: user.name,
    phone: user.phone || "",
    tokenVersion: user.tokenVersion ?? 0,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: !!user.mustChangePassword,
  };
}

function publicUser(payload: SessionPayload, locale: string) {
  return {
    id: payload.sub,
    role: payload.role,
    name: payload.name,
    phone: payload.phone,
    locale,
    mustChangePassword: payload.mustChangePassword,
    tenancyId: payload.tenancyId,
    tenantProfileId: payload.tenantProfileId,
  };
}

async function storeRefreshToken(input: {
  userId: string;
  deviceId: string;
  familyId: string;
  ip?: string;
  session?: ClientSession;
}) {
  const refreshToken = newRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await MobileRefreshTokenModel.create(
    [
      {
        userId: input.userId,
        tokenHash: hashRefreshToken(refreshToken),
        familyId: input.familyId,
        deviceId: input.deviceId,
        expiresAt,
        createdByIp: input.ip,
      },
    ],
    sessionOptions(input.session)
  );
  return { refreshToken, expiresAt };
}

async function issueSession(input: {
  payload: SessionPayload;
  locale: string;
  deviceId: string;
  familyId?: string;
  ip?: string;
  session?: ClientSession;
}) {
  const familyId = input.familyId || randomBytes(18).toString("base64url");
  const accessToken = await signMobileAccessToken(input.payload);
  const { refreshToken, expiresAt } = await storeRefreshToken({
    userId: input.payload.sub,
    deviceId: input.deviceId,
    familyId,
    ip: input.ip,
    session: input.session,
  });
  return {
    accessToken,
    refreshToken,
    accessExpiresIn: MOBILE_ACCESS_TTL_SECONDS,
    refreshExpiresAt: expiresAt,
    user: publicUser(input.payload, input.locale),
  };
}

/** Phone/email + password -> short access token + rotating refresh token. */
export async function loginMobile(input: unknown, meta: { ip?: string } = {}) {
  const data = mobileLoginSchema.parse(input);
  const { payload, locale } = await authenticate({ identifier: data.identifier, password: data.password });
  await connectDB();
  await DeviceModel.findOneAndUpdate(
    { userId: payload.sub, deviceId: data.deviceId },
    { $set: { platform: data.platform, appVersion: data.appVersion, locale: data.locale || locale, lastSeenAt: new Date() } },
    { upsert: true, returnDocument: "after" }
  );
  await writeAudit({
    ownerId: payload.role === "SUPER_ADMIN" ? undefined : payload.sub,
    actorId: payload.sub,
    action: "mobile.login",
    entityType: "User",
    entityId: payload.sub,
    after: { deviceId: data.deviceId, platform: data.platform },
  });
  return issueSession({ payload, locale, deviceId: data.deviceId, ip: meta.ip });
}

/** Rotates a refresh token. Presenting a rotated token revokes the whole family. */
export async function refreshMobileSession(input: unknown) {
  const data = mobileRefreshSchema.parse(input);
  return runInTransaction(async (session) => {
    const tokenHash = hashRefreshToken(data.refreshToken);
    const row: any = await MobileRefreshTokenModel.findOne({ tokenHash }).session(session ?? null);
    if (!row) throw new AppError("Session expired. Sign in again.", 401, "INVALID_REFRESH");
    if (row.replacedByHash) {
      await MobileRefreshTokenModel.updateMany(
        { familyId: row.familyId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), reuseDetectedAt: new Date() } },
        sessionOptions(session)
      );
      throw new AppError("Session expired. Sign in again.", 401, "REFRESH_REUSE");
    }
    if (row.revokedAt || new Date(row.expiresAt) <= new Date()) {
      throw new AppError("Session expired. Sign in again.", 401, "INVALID_REFRESH");
    }
    if (row.deviceId !== data.deviceId) throw new AppError("Session expired. Sign in again.", 401, "INVALID_REFRESH");

    const user: any = await UserModel.findById(row.userId).session(session ?? null);
    if (!user || !user.isActive) throw new AppError("Session expired. Sign in again.", 401, "SESSION_REVOKED");
    if (user.role === "TENANT" && !user.activeTenancyId) throw new AppError("Session expired. Sign in again.", 401, "SESSION_REVOKED");

    const payload = toPayload(user);
    const accessToken = await signMobileAccessToken(payload);
    const next = await storeRefreshToken({ userId: payload.sub, deviceId: data.deviceId, familyId: row.familyId, session });
    row.revokedAt = new Date();
    row.replacedByHash = hashRefreshToken(next.refreshToken);
    row.lastUsedAt = new Date();
    await row.save(sessionOptions(session));
    await DeviceModel.updateOne({ userId: row.userId, deviceId: data.deviceId }, { $set: { lastSeenAt: new Date(), locale: user.locale || "en" } }, sessionOptions(session));

    return {
      accessToken,
      refreshToken: next.refreshToken,
      accessExpiresIn: MOBILE_ACCESS_TTL_SECONDS,
      refreshExpiresAt: next.expiresAt,
      user: publicUser(payload, user.locale || "en"),
    };
  });
}

/** Revokes every refresh-token family for a user (password reset / deactivation). */
export async function revokeAllMobileRefreshTokens(userId: string, session?: ClientSession) {
  await MobileRefreshTokenModel.updateMany(
    { userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
    sessionOptions(session)
  );
}

/** Revokes the refresh-token family for this device and clears its push token. */
export async function logoutMobile(userId: string, input: unknown) {
  const data = mobileLogoutSchema.parse(input);
  if (data.refreshToken) {
    const row: any = await MobileRefreshTokenModel.findOne({ tokenHash: hashRefreshToken(data.refreshToken), userId }).lean();
    if (row) {
      await MobileRefreshTokenModel.updateMany({ userId, familyId: row.familyId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
    }
  }
  if (data.deviceId) {
    await DeviceModel.updateOne({ userId, deviceId: data.deviceId }, { $unset: { pushToken: "" }, $set: { lastSeenAt: new Date() } });
  }
  return { ok: true };
}

export async function logoutAllMobile(userId: string) {
  await revokeAllMobileRefreshTokens(userId);
  await DeviceModel.updateMany({ userId }, { $unset: { pushToken: "" } });
  await writeAudit({ ownerId: userId, actorId: userId, action: "mobile.logout_all", entityType: "User", entityId: userId });
  return { ok: true };
}

/** Changes the password, revokes every mobile session and re-issues tokens for this device. */
export async function changeMobilePassword(user: MobileViewer, input: unknown, meta: { ip?: string } = {}) {
  const data = mobileChangePasswordSchema.parse(input);
  const { payload } = await changePassword(user.sub, user.tokenVersion, {
    currentPassword: data.currentPassword,
    newPassword: data.newPassword,
    confirmPassword: data.confirmPassword,
  });
  await revokeAllMobileRefreshTokens(user.sub);
  return issueSession({ payload, locale: user.locale, deviceId: data.deviceId, ip: meta.ip });
}

export async function registerDevice(userId: string, input: unknown) {
  const data = mobileDeviceSchema.parse(input);
  // A push token belongs to exactly one device row.
  if (data.pushToken) await DeviceModel.updateMany({ pushToken: data.pushToken, userId: { $ne: userId } }, { $unset: { pushToken: "" } });
  const device = await DeviceModel.findOneAndUpdate(
    { userId, deviceId: data.deviceId },
    {
      $set: {
        platform: data.platform,
        appVersion: data.appVersion,
        locale: data.locale || "en",
        lastSeenAt: new Date(),
        ...(data.pushToken ? { pushToken: data.pushToken } : {}),
      },
    },
    { upsert: true, returnDocument: "after" }
  ).lean();
  return { id: String((device as any)._id), deviceId: data.deviceId };
}

export async function removeDevice(userId: string, id: string) {
  const removed = await DeviceModel.findOneAndDelete({ _id: id, userId }).lean();
  if (!removed) throw new AppError("Device not found", 404, "NOT_FOUND");
  return { ok: true };
}

export type MobileViewer = SessionPayload & { locale: "en" | "bn"; user: any };

/**
 * Bearer-token guard for mobile routes. Revalidates the user against the DB
 * (tokenVersion, active flag, active tenancy) exactly like the web session.
 */
export async function requireMobileAuth(
  request: Request,
  options: { roles?: SessionRole[]; allowMustChangePassword?: boolean } = {}
): Promise<MobileViewer> {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new AppError("Missing access token", 401, "UNAUTHORIZED");
  let payload: SessionPayload;
  try {
    payload = await verifyMobileAccessToken(token);
  } catch {
    throw new AppError("Invalid or expired access token", 401, "INVALID_TOKEN");
  }
  await connectDB();
  const user: any = await UserModel.findById(payload.sub).lean();
  if (!user || !user.isActive) throw new AppError("Session revoked", 401, "SESSION_REVOKED");
  if ((user.tokenVersion ?? 0) !== payload.tokenVersion) throw new AppError("Session revoked", 401, "SESSION_REVOKED");
  if (user.role === "TENANT" && !user.activeTenancyId) throw new AppError("Session revoked", 401, "SESSION_REVOKED");
  if (options.roles && !options.roles.includes(user.role as SessionRole)) throw new AppError("Forbidden", 403, "FORBIDDEN");
  if (user.mustChangePassword && !options.allowMustChangePassword) {
    throw new AppError("Password change required", 403, "PASSWORD_CHANGE_REQUIRED");
  }
  return {
    sub: String(user._id),
    role: user.role,
    name: user.name,
    phone: user.phone || "",
    tokenVersion: user.tokenVersion ?? 0,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: !!user.mustChangePassword,
    locale: user.locale === "bn" ? "bn" : "en",
    user,
  };
}
