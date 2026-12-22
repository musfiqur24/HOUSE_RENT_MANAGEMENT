import { isAllowedDeepLink, mapWebLinkToMobileRoute } from "../src/lib/deepLinking";

describe("deep link mapping", () => {
  it("maps web invoice notification links onto the tenant invoice route", () => {
    expect(mapWebLinkToMobileRoute("/portal/invoices/6b2a6b36f174222dd38266ad")).toBe("/(tenant)/invoices/6b2a6b36f174222dd38266ad");
  });

  it("maps admin payment links", () => {
    expect(mapWebLinkToMobileRoute("/admin/payments/6b2a6b37f174222dd3826700")).toBe("/(admin)/payments/6b2a6b37f174222dd3826700");
  });

  it("maps public invoice links", () => {
    expect(mapWebLinkToMobileRoute("/i/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG")).toBe("/i/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG");
  });

  it("falls back to the tenant home for unknown portal links", () => {
    expect(mapWebLinkToMobileRoute("/portal/whatever")).toBe("/(tenant)/(tabs)");
  });

  it("rejects external and protocol-relative URLs", () => {
    expect(mapWebLinkToMobileRoute("https://evil.example/portal")).toBeNull();
    expect(mapWebLinkToMobileRoute("//evil.example")).toBeNull();
    expect(isAllowedDeepLink("javascript:alert(1)")).toBe(false);
  });
});
