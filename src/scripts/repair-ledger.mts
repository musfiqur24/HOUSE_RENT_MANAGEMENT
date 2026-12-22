import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Recomputes the stored runningBalance of every ledger entry in insertion
 * order. Needed for ledgers written before the ordering fix (a back-dated
 * payment could be skipped when computing the next balance).
 *
 * Dry-run by default; pass --yes to write.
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
const { LedgerEntryModel } = await import("../modules/ledger/model");

const CONFIRM = process.argv.includes("--yes");

async function main() {
  await connectDB();
  const tenancyIds = await LedgerEntryModel.distinct("tenancyId");
  let totalWrong = 0;
  const writes: any[] = [];

  for (const tenancyId of tenancyIds) {
    const entries: any[] = await LedgerEntryModel.find({ tenancyId }).sort({ createdAt: 1, _id: 1 }).lean();
    let running = 0;
    let wrong = 0;
    for (const entry of entries) {
      running += (entry.debit || 0) - (entry.credit || 0);
      if (entry.runningBalance !== running) {
        wrong += 1;
        writes.push({ updateOne: { filter: { _id: entry._id }, update: { $set: { runningBalance: running } } } });
      }
    }
    if (wrong) console.log(`  tenancy ${String(tenancyId).slice(-6)}: ${wrong} wrong running balance(s) of ${entries.length}`);
    totalWrong += wrong;
  }

  console.log(`\n${totalWrong} ledger entr${totalWrong === 1 ? "y" : "ies"} need repair.`);
  if (!totalWrong) process.exit(0);
  if (!CONFIRM) {
    console.log("Re-run with --yes to write the corrected balances.");
    process.exit(0);
  }
  const result = await LedgerEntryModel.bulkWrite(writes);
  console.log(`Repaired ${result.modifiedCount} entries.`);
  process.exit(0);
}

main().catch((error) => {
  console.error("Ledger repair failed:", error?.message || error);
  process.exit(1);
});
