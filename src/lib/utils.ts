import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function monthKey(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function nowDhaka() {
  return new Date();
}

export function safeId(v: unknown) {
  return typeof v === "string" ? v : (v as { toString(): string })?.toString?.() ?? "";
}

/** True for a 24-hex Mongo ObjectId string. Guards queries against CastError on bad URL params or stale refs. */
export function isObjectId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);
}

export function randomPassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export function slugUnit(building: string, floor: string, n: number) {
  const b = building.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase() || "B";
  const f = floor.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3).toUpperCase() || "F";
  return `${b}-${f}-A${String(n).padStart(2, "0")}`;
}
