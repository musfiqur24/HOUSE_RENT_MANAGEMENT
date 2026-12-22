/** Money is integer minor units end to end; format only at the edge. */
export function formatMoney(minor: number | null | undefined, locale = "en", currency = "BDT") {
  const value = (minor || 0) / 100;
  try {
    return new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-BD", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function toMinor(value: number | string) {
  const number = typeof value === "string" ? Number(value) : value;
  return Math.round((number + Number.EPSILON) * 100);
}

export function fromMinor(minor: number) {
  return (minor / 100).toFixed(2);
}
