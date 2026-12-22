import { getSession } from "./session";
import { connectDB } from "./db";
import { UserModel } from "@/modules/auth/model";

/** Returns session only if it is still valid against DB (tokenVersion/isActive). */
export async function getCurrentUser() {
  const session = await getSession();
  if (!session) return null;
  await connectDB();
  const user = await UserModel.findById(session.sub).lean();
  if (!user || !user.isActive) return null;
  if ((user.tokenVersion ?? 0) !== session.tokenVersion) return null;
  // For tenants, tenancy must still be active on the user record.
  if (user.role === "TENANT" && !user.activeTenancyId) return null;
  return {
    ...session,
    name: user.name,
    email: user.email ?? "",
    phone: user.phone ?? "",
    role: user.role,
    tokenVersion: user.tokenVersion ?? 0,
    tenantProfileId: user.tenantProfileId ? String(user.tenantProfileId) : undefined,
    tenancyId: user.activeTenancyId ? String(user.activeTenancyId) : undefined,
    mustChangePassword: !!user.mustChangePassword,
  };
}
