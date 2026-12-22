import type { ClientSession } from "mongoose";
import { connectDB } from "@/lib/db";
import { LedgerEntryModel, LedgerSequenceModel, type LedgerEntryType } from "./model";

/** Pure running-balance step used by the ledger writer and unit tests. */
export function nextRunningBalance(previous: number, debit = 0, credit = 0) {
  return previous + Math.max(0, Math.round(debit)) - Math.max(0, Math.round(credit));
}

export type LedgerEntryInput = {
  ownerId?: string;
  tenancyId: string;
  date?: Date;
  type: LedgerEntryType;
  debit?: number;
  credit?: number;
  amount?: number;
  refType?: string;
  refId?: string;
  note?: string;
  createdBy?: string;
  idempotencyKey?: string;
};

/** Latest running balance for a tenancy (0 when the ledger is empty). */
export async function getLedgerBalance(tenancyId: string, session?: ClientSession): Promise<number> {
  await connectDB();
  // Insertion order, NOT the business date: a back-dated payment can be
  // appended after newer entries and still be the tail of the chain.
  let query = LedgerEntryModel.findOne({ tenancyId }).sort({ createdAt: -1, _id: -1 }).select("runningBalance");
  if (session) query = query.session(session);
  const last: any = await query.lean();
  return Number(last?.runningBalance) || 0;
}

export async function hasLedgerEntries(tenancyId: string, session?: ClientSession): Promise<boolean> {
  await connectDB();
  let query = LedgerEntryModel.findOne({ tenancyId }).select("_id");
  if (session) query = query.session(session);
  return Boolean(await query.lean());
}

/**
 * Appends one ledger row, computing its running balance from the latest row.
 * When a session is provided the tenancy sequence is bumped first so two
 * concurrent transactions on the same tenancy cannot read the same balance.
 */
export async function postLedgerEntry(input: LedgerEntryInput, session?: ClientSession) {
  await connectDB();

  if (input.idempotencyKey) {
    let existingQuery = LedgerEntryModel.findOne({ idempotencyKey: input.idempotencyKey });
    if (session) existingQuery = existingQuery.session(session);
    const existing = await existingQuery.lean();
    if (existing) return existing;
  }

  if (session) {
    // Serializes ledger writers for this tenancy; a conflicting transaction retries.
    await LedgerSequenceModel.findOneAndUpdate(
      { tenancyId: input.tenancyId },
      { $inc: { seq: 1 } },
      { upsert: true, session }
    );
  }

  const previous = await getLedgerBalance(input.tenancyId, session);
  const debit = Math.max(0, Math.round(input.debit || 0));
  const credit = Math.max(0, Math.round(input.credit || 0));
  const doc = {
    ownerId: input.ownerId,
    tenancyId: input.tenancyId,
    date: input.date || new Date(),
    type: input.type,
    debit,
    credit,
    amount: Math.max(0, Math.round(input.amount || 0)),
    runningBalance: nextRunningBalance(previous, debit, credit),
    refType: input.refType,
    refId: input.refId,
    note: input.note,
    createdBy: input.createdBy,
    idempotencyKey: input.idempotencyKey,
  };
  if (session) return (await LedgerEntryModel.create([doc], { session }))[0];
  return LedgerEntryModel.create(doc);
}

export type LedgerFilter = {
  from?: Date;
  to?: Date;
  type?: LedgerEntryType;
  limit?: number;
};

export async function listLedgerEntries(tenancyId: string, filter: LedgerFilter = {}, viewerOwnerId?: string) {
  await connectDB();
  const query: Record<string, unknown> = { tenancyId };
  if (viewerOwnerId) query.ownerId = viewerOwnerId;
  if (filter.type) query.type = filter.type;
  if (filter.from || filter.to) {
    query.date = {
      ...(filter.from ? { $gte: filter.from } : {}),
      ...(filter.to ? { $lte: filter.to } : {}),
    };
  }
  return LedgerEntryModel.find(query).sort({ createdAt: 1, _id: 1 }).limit(Math.min(filter.limit ?? 500, 2000)).lean();
}

/** Sum of debits/credits for a filtered slice of the statement. */
export function summarizeLedger(entries: Array<{ debit?: number; credit?: number; runningBalance?: number }>) {
  return entries.reduce<{ debit: number; credit: number; closingBalance: number }>(
    (acc, entry) => ({
      debit: acc.debit + (entry.debit || 0),
      credit: acc.credit + (entry.credit || 0),
      closingBalance: entry.runningBalance ?? acc.closingBalance,
    }),
    { debit: 0, credit: 0, closingBalance: 0 }
  );
}
