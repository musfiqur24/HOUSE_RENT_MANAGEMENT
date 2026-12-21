import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Creates (or updates) the single platform account: the super admin.
 *
 * There is intentionally NO demo/dummy data. Buildings, tenants, invoices and
 * payments are all created through the app by real users. Re-running the seed
 * only resets the super admin credentials to the configured SEED_ADMIN_* values.
 */

for (const file of [".env.local", ".env"]) {
  const full = path.resolve(process.cwd(), file);
  if (existsSync(full)) {
    const load = (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile;
    if (typeof load === "function") load(full);
    break;
  }
}

const { connectDB } = await import("../lib/db");
const { env } = await import("../lib/env");
const { hashPassword } = await import("../lib/password");
const { UserModel } = await import("../modules/auth/model");

async function upsertSuperAdmin() {
  if (process.env.NODE_ENV === "production" && (!process.env.SEED_ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD === "Admin@12345")) {
    throw new Error("Set a strong SEED_ADMIN_PASSWORD (not the default) before seeding in production");
  }
  const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
  const admin = await UserModel.findOneAndUpdate(
    { phone: env.SEED_ADMIN_PHONE },
    {
      $set: {
        role: "SUPER_ADMIN",
        name: env.SEED_ADMIN_NAME,
        passwordHash,
        mustChangePassword: false,
        isActive: true,
      },
      $setOnInsert: { tokenVersion: 0 },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean();
  console.log(`Super admin ready: ${env.SEED_ADMIN_PHONE}${process.env.NODE_ENV === "production" ? "" : ` / ${env.SEED_ADMIN_PASSWORD}`}`);
  return String(admin._id);
}

async function main() {
  await connectDB();
  console.log("Seeding platform account (no demo data)...");
  await upsertSuperAdmin();
  console.log("Seed complete. Sign in as the super admin and create admins from the Admins page.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seed failed:", err?.message || err);
  process.exit(1);
});
