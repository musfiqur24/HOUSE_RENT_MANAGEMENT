import { randomBytes } from "crypto";
import { LedgerSequenceModel } from "./model";

const LOCK_MS = 20_000;
const WAIT_MS = 30_000;

/**
 * Cross-process mutex per tenancy for deployments without MongoDB
 * transactions (standalone MongoDB in development). Production uses
 * transactions instead; this only prevents concurrent writers from computing
 * the same ledger running balance.
 */
export async function withTenancyLock<T>(tenancyId: string, work: () => Promise<T>): Promise<T> {
  const owner = randomBytes(8).toString("hex");
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const now = new Date();
    try {
      const doc: any = await LedgerSequenceModel.findOneAndUpdate(
        { tenancyId, $or: [{ lockedUntil: { $lt: now } }, { lockedUntil: { $exists: false } }] },
        {
          $set: { lockedUntil: new Date(Date.now() + LOCK_MS), lockOwner: owner },
          $setOnInsert: { seq: 0 },
        },
        { upsert: true, returnDocument: "after" }
      );
      if (doc && doc.lockOwner === owner) break;
    } catch (error: any) {
      // Upsert collided with an existing, currently locked document: retry.
      if (error?.code !== 11000) throw error;
    }
    if (Date.now() > deadline) throw new Error("Another payment is in progress for this tenancy. Try again.");
    await new Promise((resolve) => setTimeout(resolve, 40 + Math.random() * 80));
  }
  try {
    return await work();
  } finally {
    await LedgerSequenceModel.updateOne({ tenancyId, lockOwner: owner }, { $unset: { lockedUntil: 1, lockOwner: 1 } });
  }
}
