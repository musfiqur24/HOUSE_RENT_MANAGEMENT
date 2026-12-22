import test from "node:test";
import assert from "node:assert/strict";
import { hashRefreshToken } from "./service";
import {
  signMobileAccessToken,
  signSessionToken,
  verifyMobileAccessToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth-token";

const SECRET = "test-secret-at-least-32-characters-long!!";
const payload: SessionPayload = {
  sub: "6b2a6b35f174222dd382669e",
  role: "TENANT",
  name: "Test Tenant",
  phone: "01710000001",
  tokenVersion: 3,
  tenancyId: "6b2a6b36f174222dd38266ad",
  mustChangePassword: false,
};

test("refresh tokens are stored as SHA-256 hashes", () => {
  assert.match(hashRefreshToken("abc"), /^[a-f0-9]{64}$/);
  assert.equal(hashRefreshToken("abc"), hashRefreshToken("abc"));
  assert.notEqual(hashRefreshToken("abc"), hashRefreshToken("abd"));
});

test("mobile access tokens round-trip with the shared claims", async () => {
  const token = await signMobileAccessToken(payload, SECRET);
  const verified = await verifyMobileAccessToken(token, SECRET);
  assert.equal(verified.sub, payload.sub);
  assert.equal(verified.role, "TENANT");
  assert.equal(verified.tenancyId, payload.tenancyId);
  assert.equal(verified.tokenVersion, 3);
});

test("a web cookie token cannot be replayed as a mobile bearer token", async () => {
  const web = await signSessionToken(payload, SECRET);
  await assert.rejects(() => verifyMobileAccessToken(web, SECRET));
});

test("a mobile token cannot be used as a web session", async () => {
  const mobile = await signMobileAccessToken(payload, SECRET);
  await assert.rejects(() => verifySessionToken(mobile, SECRET));
});
