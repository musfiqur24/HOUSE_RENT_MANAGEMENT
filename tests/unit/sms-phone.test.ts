import { describe, expect, it } from "vitest";
import { isValidE164, maskPhone, normalizePhone } from "@/modules/sms/phone";

describe("phone normalization", () => {
  it("converts a local Bangladesh mobile to E.164", () => {
    expect(normalizePhone("01712345678")).toBe("+8801712345678");
  });

  it("handles country code with and without plus", () => {
    expect(normalizePhone("8801712345678")).toBe("+8801712345678");
    expect(normalizePhone("+8801712345678")).toBe("+8801712345678");
  });

  it("strips spaces, dashes, dots and parentheses", () => {
    expect(normalizePhone("+880 171-234.5678")).toBe("+8801712345678");
    expect(normalizePhone("(017) 1234-5678")).toBe("+8801712345678");
  });

  it("accepts a 10-digit local mobile without leading zero", () => {
    expect(normalizePhone("1712345678")).toBe("+8801712345678");
  });

  it("accepts other valid E.164 numbers", () => {
    expect(normalizePhone("+14155552671")).toBe("+14155552671");
  });

  it.each(["", "   ", "abc", "12345", "0171234567", "017123456789", "+0123456789"])(
    "rejects invalid input %j",
    (value) => {
      expect(normalizePhone(value)).toBeNull();
    }
  );

  it("validates E.164 shape", () => {
    expect(isValidE164("+8801712345678")).toBe(true);
    expect(isValidE164("8801712345678")).toBe(false);
    expect(isValidE164("+0123456789")).toBe(false);
  });

  it("masks the middle of a number", () => {
    const masked = maskPhone("+8801712345678");
    expect(masked).toContain("678");
    expect(masked).not.toContain("1712345");
    expect(masked.startsWith("+8801")).toBe(true);
  });
});
