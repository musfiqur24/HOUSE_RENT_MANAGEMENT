export function formatMoney(minor: number, currency = "BDT") {
  const amount = minor / 100;
  return new Intl.NumberFormat("en-BD", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
}

export function toMinor(amount: number | string) {
  const n = typeof amount === "string" ? Number(amount) : amount;
  return Math.round((n + Number.EPSILON) * 100);
}

export function fromMinor(minor: number) {
  return (minor / 100).toFixed(2);
}
