import test from "node:test";
import assert from "node:assert/strict";
import { nextRunningBalance, summarizeLedger } from "./service";

test("running balance adds debits and subtracts credits", () => {
  assert.equal(nextRunningBalance(0, 1_200_000, 0), 1_200_000);
  assert.equal(nextRunningBalance(1_200_000, 0, 500_000), 700_000);
  assert.equal(nextRunningBalance(700_000, 0, 1_000_000), -300_000);
});

test("credit application is zero-net and does not move the balance", () => {
  assert.equal(nextRunningBalance(500_000, 0, 0), 500_000);
});

test("a reversal restores the debit", () => {
  assert.equal(nextRunningBalance(-500_000, 1_500_000, 0), 1_000_000);
});

test("summarizeLedger totals debit/credit and keeps the closing balance", () => {
  const summary = summarizeLedger([
    { debit: 1_000, credit: 0, runningBalance: 1_000 },
    { debit: 0, credit: 400, runningBalance: 600 },
    { debit: 0, credit: 600, runningBalance: 0 },
  ]);
  assert.deepEqual(summary, { debit: 1_000, credit: 1_000, closingBalance: 0 });
});
