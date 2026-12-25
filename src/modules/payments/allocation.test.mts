import test from "node:test";
import assert from "node:assert/strict";
import { planAllocation, invoiceStatusAfterPayment, daysOverdue, creditFromAllocations, type AllocatableInvoice } from "./allocation";

const invoices: AllocatableInvoice[] = [
  { id: "feb", period: "2026-02", dueDate: "2026-02-10", balance: 1_200_000 },
  { id: "jan", period: "2026-01", dueDate: "2026-01-10", balance: 1_200_000 },
  { id: "mar", period: "2026-03", dueDate: "2026-03-10", balance: 1_200_000 },
];

test("FIFO allocates the oldest invoice first", () => {
  const plan = planAllocation({ amount: 1_200_000, invoices });
  assert.deepEqual(plan.allocations, [{ invoiceId: "jan", amount: 1_200_000 }]);
  assert.equal(plan.credit, 0);
});

test("partial payment leaves the rest of the invoice unpaid and no credit", () => {
  const plan = planAllocation({ amount: 500_000, invoices });
  assert.deepEqual(plan.allocations, [{ invoiceId: "jan", amount: 500_000 }]);
  assert.equal(plan.credit, 0);
});

test("lump sum after a two-month gap closes three months", () => {
  const plan = planAllocation({ amount: 3_600_000, invoices });
  assert.deepEqual(plan.allocations.map((a) => a.invoiceId), ["jan", "feb", "mar"]);
  assert.equal(plan.allocations.reduce((sum, a) => sum + a.amount, 0), 3_600_000);
  assert.equal(plan.credit, 0);
});

test("overpayment becomes tenant credit", () => {
  const plan = planAllocation({ amount: 4_000_000, invoices });
  assert.equal(plan.credit, 400_000);
  assert.equal(plan.allocations.reduce((sum, a) => sum + a.amount, 0), 3_600_000);
});

test("admin override chooses a later invoice", () => {
  const plan = planAllocation({ amount: 500_000, invoices, override: [{ invoiceId: "mar", amount: 500_000 }] });
  assert.deepEqual(plan.allocations, [{ invoiceId: "mar", amount: 500_000 }]);
  assert.equal(plan.credit, 0);
});

test("override remainder becomes credit, not FIFO", () => {
  const plan = planAllocation({ amount: 500_000, invoices, override: [{ invoiceId: "mar", amount: 300_000 }] });
  assert.deepEqual(plan.allocations, [{ invoiceId: "mar", amount: 300_000 }]);
  assert.equal(plan.credit, 200_000);
});

test("override cannot allocate more than the invoice balance", () => {
  const plan = planAllocation({ amount: 500_000, invoices, override: [{ invoiceId: "jan", amount: 500_000 }, { invoiceId: "jan", amount: 500_000 }] });
  assert.equal(plan.allocations.reduce((sum, a) => sum + a.amount, 0), 500_000);
  assert.equal(plan.credit, 0);
});

test("override for a foreign invoice throws", () => {
  assert.throws(() => planAllocation({ amount: 100, invoices, override: [{ invoiceId: "nope", amount: 100 }] }), /does not belong/);
});

test("preferred invoice is allocated first, then FIFO", () => {
  const plan = planAllocation({ amount: 1_300_000, invoices, preferredInvoiceId: "mar" });
  assert.deepEqual(plan.allocations, [
    { invoiceId: "mar", amount: 1_200_000 },
    { invoiceId: "jan", amount: 100_000 },
  ]);
});

test("zero or negative payments are rejected", () => {
  assert.throws(() => planAllocation({ amount: 0, invoices }), /positive/);
});

test("invoice status: paid, partial, overdue, issued", () => {
  const now = new Date("2026-03-15");
  assert.equal(invoiceStatusAfterPayment({ total: 100, paidAmount: 100, balance: 0, dueDate: "2026-03-01", now }), "PAID");
  assert.equal(invoiceStatusAfterPayment({ total: 100, paidAmount: 40, balance: 60, dueDate: "2026-03-20", now }), "PARTIALLY_PAID");
  assert.equal(invoiceStatusAfterPayment({ total: 100, paidAmount: 40, balance: 60, dueDate: "2026-03-01", now }), "PARTIALLY_PAID");
  assert.equal(invoiceStatusAfterPayment({ total: 100, paidAmount: 0, balance: 100, dueDate: "2026-03-01", now }), "OVERDUE");
  assert.equal(invoiceStatusAfterPayment({ total: 100, paidAmount: 0, balance: 100, dueDate: "2026-03-20", now }), "ISSUED");
});

test("daysOverdue ignores future due dates", () => {
  const now = new Date("2026-03-15");
  assert.equal(daysOverdue("2026-03-01", now), 14);
  assert.equal(daysOverdue("2026-03-20", now), 0);
});

test("credit is payment money minus allocations, never negative", () => {
  assert.equal(creditFromAllocations(1_500_000, 1_000_000), 500_000);
  assert.equal(creditFromAllocations(1_000_000, 1_000_000), 0);
  assert.equal(creditFromAllocations(500_000, 900_000), 0);
});
