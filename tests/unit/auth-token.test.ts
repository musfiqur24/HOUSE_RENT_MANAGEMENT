import { afterEach, describe, expect, it, vi } from "vitest";
import { DEV_AUTH_SECRET, resolveAuthSecret, signSessionToken, verifySessionToken, type SessionPayload } from "@/lib/auth-token";

const SECRET = "test-secret-at-least-32-characters-long!!";
const payload: SessionPayload = {
  sub: "507f1f77bcf86cd799439011",
  role: "ADMIN",
  name: "Admin User",
  phone: "01700000000",
  tokenVersion: 3,
  mustChangePassword: false,
};

afterEach(() => vi.unstubAllEnvs());

describe("session JWT", () => {
  it("round-trips claims including the role", async () => {
    const token = await signSessionToken(payload, SECRET);
    await expect(verifySessionToken(token, SECRET)).resolves.toMatchObject(payload);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSessionToken(payload, SECRET);
    await expect(verifySessionToken(token, "another-secret-at-least-32-chars-long!")).rejects.toThrow();
  });

  it("rejects a tampered role claim", async () => {
    const token = await signSessionToken(payload, SECRET);
    const [header, body, signature] = token.split(".");
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    claims.role = "SUPER_ADMIN";
    const tampered = `${header}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${signature}`;
    await expect(verifySessionToken(tampered, SECRET)).rejects.toThrow();
  });

  it("rejects an unknown role even when correctly signed", async () => {
    const token = await signSessionToken({ ...payload, role: "HACKER" as SessionPayload["role"] }, SECRET);
    await expect(verifySessionToken(token, SECRET)).rejects.toThrow(/role/i);
  });

  it("rejects a token with a missing tokenVersion", async () => {
    const token = await signSessionToken({ ...payload, tokenVersion: undefined as unknown as number }, SECRET);
    await expect(verifySessionToken(token, SECRET)).rejects.toThrow(/version/i);
  });

  it("sets issuer, audience and a 24-hour expiry", async () => {
    const token = await signSessionToken(payload, SECRET);
    const claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    expect(claims.iss).toBe("home-rental");
    expect(claims.aud).toBe("home-rental-web");
    expect(claims.exp - claims.iat).toBe(60 * 60 * 24);
    expect(claims.role).toBe("ADMIN");
  });

  it("keeps the dev secret usable outside production", () => {
    expect(resolveAuthSecret(undefined)).toBe(DEV_AUTH_SECRET);
  });

  it("fails closed in production when the secret is missing, default or short", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => resolveAuthSecret(undefined)).toThrow(/AUTH_SECRET/);
    expect(() => resolveAuthSecret(DEV_AUTH_SECRET)).toThrow(/AUTH_SECRET/);
    expect(() => resolveAuthSecret("short-secret")).toThrow(/AUTH_SECRET/);
    expect(() => resolveAuthSecret("a".repeat(32))).not.toThrow();
  });
});
