import { describe, expect, it } from "vitest";
import { countSmsParts, renderTemplate } from "@/modules/sms/template";

describe("SMS template rendering", () => {
  it("replaces every payment placeholder", () => {
    const out = renderTemplate(
      "Hi {{tenantName}}, {{amount}} for {{month}} ({{unit}}) receipt {{receiptNo}} - {{orgName}}",
      {
        tenantName: "Rahim",
        amount: "BDT 5,000",
        month: "December 2026",
        unit: "A-301",
        receiptNo: "RCP-000001",
        orgName: "Home Rental",
      }
    );
    expect(out).toBe("Hi Rahim, BDT 5,000 for December 2026 (A-301) receipt RCP-000001 - Home Rental");
  });

  it("tolerates whitespace inside braces", () => {
    expect(renderTemplate("Hi {{ tenantName }}", { tenantName: "Rahim" })).toBe("Hi Rahim");
  });

  it("leaves unknown placeholders visible", () => {
    expect(renderTemplate("Hi {{nope}}", { tenantName: "Rahim" })).toBe("Hi {{nope}}");
  });
});

describe("SMS character counter", () => {
  it("counts English as 160 chars per part", () => {
    expect(countSmsParts("a".repeat(160))).toMatchObject({ encoding: "ENGLISH", perPart: 160, parts: 1 });
    expect(countSmsParts("a".repeat(161))).toMatchObject({ encoding: "ENGLISH", parts: 2 });
  });

  it("counts Bangla as 70 chars per part", () => {
    const bangla = "আপনার পেমেন্ট পেয়েছি। ";
    const seventy = "আ".repeat(70);
    expect(countSmsParts(seventy)).toMatchObject({ encoding: "BANGLA", perPart: 70, parts: 1 });
    expect(countSmsParts(`${seventy}আ`)).toMatchObject({ encoding: "BANGLA", parts: 2 });
    expect(countSmsParts(bangla).encoding).toBe("BANGLA");
  });

  it("counts by code points, not UTF-16 units", () => {
    // Astral-plane characters count once each.
    expect(countSmsParts("😀".repeat(10)).length).toBe(10);
  });
});
