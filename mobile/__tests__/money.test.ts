import { formatMoney, toMinor } from "../src/lib/money";

describe("money helpers", () => {
  it("converts major units to integer minor units", () => {
    expect(toMinor(12500.5)).toBe(1250050);
    expect(toMinor("0.1")).toBe(10);
    expect(toMinor(19.99)).toBe(1999);
  });

  it("formats minor units without losing precision", () => {
    expect(formatMoney(150000, "en")).toContain("1,500.00");
    expect(formatMoney(-2500, "en")).toContain("25.00");
  });
});
