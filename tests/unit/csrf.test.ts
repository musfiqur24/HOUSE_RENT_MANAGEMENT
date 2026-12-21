import { describe, expect, it } from "vitest";
import { assertSameOrigin } from "@/lib/csrf";

function request(headers: Record<string, string>) {
  return new Request("http://localhost:3000/api/payments", { method: "POST", headers });
}

describe("same-origin check for cookie-authenticated mutations", () => {
  it("accepts the configured origin", () => {
    expect(() => assertSameOrigin(request({ origin: "http://localhost:3000" }))).not.toThrow();
  });

  it("rejects a foreign origin", () => {
    expect(() => assertSameOrigin(request({ origin: "https://evil.example" }))).toThrowError(
      expect.objectContaining({ code: "CSRF_BLOCKED" })
    );
  });

  it("falls back to referer when origin is absent", () => {
    expect(() => assertSameOrigin(request({ referer: "http://localhost:3000/portal/pay" }))).not.toThrow();
  });

  it("rejects requests with neither origin nor referer", () => {
    expect(() => assertSameOrigin(request({}))).toThrowError(expect.objectContaining({ code: "CSRF_BLOCKED" }));
  });

  it("rejects a foreign referer", () => {
    expect(() => assertSameOrigin(request({ referer: "https://evil.example/x" }))).toThrowError(
      expect.objectContaining({ code: "CSRF_BLOCKED" })
    );
  });
});
