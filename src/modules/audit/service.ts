import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { AuditLogModel } from "./model";

export async function writeAudit(
  entry: {
    ownerId?: string;
    actorId?: string;
    action: string;
    entityType: string;
    entityId?: string;
    before?: unknown;
    after?: unknown;
    ip?: string;
    userAgent?: string;
  },
  session?: ClientSession
) {
  await connectDB();
  await AuditLogModel.create([entry], session ? { session } : {});
}
