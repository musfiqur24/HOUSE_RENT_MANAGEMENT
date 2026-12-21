import { test, expect } from "@playwright/test";

/**
 * E2E: admin login -> assign tenant -> generated password -> tenant login -> submit payment claim -> admin approves.
 *
 * Prerequisites (this spec does NOT start them automatically):
 * - MongoDB running and reachable by MONGODB_URI used by the app.
 * - App running (e.g. `npm run dev`) at E2E_BASE_URL (default http://127.0.0.1:3000).
 * - Seeded admin user exists (run `npm run seed`). Credentials can be overridden via env:
 *     E2E_ADMIN_PHONE, E2E_ADMIN_PASSWORD
 *
 * The test creates unique data (phone/unit suffix) so it can be re-run against a dev DB.
 * It is intentionally annotated as requiring a seeded Mongo + running dev server.
 */
test.describe("admin-to-tenant payment claim flow (requires seeded Mongo + dev server)", () => {
  test.skip(!process.env.E2E_RUN, "Set E2E_RUN=1 with seeded Mongo + dev server running to execute this spec.");

  test("admin assigns tenant, tenant logs in and submits claim, admin approves", async ({ page, browser }) => {
    const adminPhone = process.env.E2E_ADMIN_PHONE || "01700000000";
    const adminPassword = process.env.E2E_ADMIN_PASSWORD || "Admin@12345";
    const suffix = Date.now().toString().slice(-6);
    const tenantName = `E2E Tenant ${suffix}`;
    const tenantPhone = `017${suffix.padStart(8, "0").slice(0, 8)}`; // unique-ish
    const unitCode = `E2E-${suffix}`;

    // 1) Admin login
    await page.goto("/login");
    await page.getByLabel("Phone number").fill(adminPhone);
    await page.getByLabel("Password").fill(adminPassword);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin\/dashboard/);

    // 2) Create minimal property graph (building -> floor -> apartment) so assignment is possible.
    await page.goto("/admin/properties");
    // create building (idempotent-ish by unique name)
    await page.getByLabel("Building name").first().fill(`E2E Building ${suffix}`);
    await page.getByRole("button", { name: "Create building" }).click();
    await expect(page.getByText(`E2E Building ${suffix}`)).toBeVisible();

    // go into building (first link containing the name)
    await page.getByRole("link", { name: new RegExp(`E2E Building ${suffix}`) }).first().click();
    await expect(page).toHaveURL(/\/admin\/properties\//);

    // create floor
    await page.getByLabel("Floor name").fill(`Floor ${suffix}`);
    await page.getByRole("button", { name: "Add floor" }).click();
    await expect(page.getByText(`Floor ${suffix}`)).toBeVisible();

    // create apartment on that floor
    await page.getByLabel("Unit code").fill(unitCode);
    await page.getByLabel("Default rent").fill("12000");
    await page.getByRole("button", { name: "Add apartment" }).click();
    await expect(page.getByText(unitCode)).toBeVisible();

    // 3) Assign tenant to the created apartment
    await page.goto("/admin/tenants");
    const apartmentSelect = page.getByLabel("Apartment");
    const apartmentOptionValue = await apartmentSelect
      .locator("option", { hasText: unitCode })
      .getAttribute("value");
    await apartmentSelect.selectOption(apartmentOptionValue!);
    await page.getByLabel("Full name").fill(tenantName);
    await page.getByLabel("Phone (login ID)").fill(tenantPhone);
    await page.getByLabel("Monthly rent").fill("12000");
    await page.getByRole("button", { name: "Assign tenant" }).click();

    // Capture generated password shown once
    const passwordBlock = page.locator("text=Temporary password (shown once):").locator("..");
    await expect(passwordBlock).toBeVisible();
    const generatedPassword = (await passwordBlock.locator("strong.font-mono").textContent())?.trim();
    expect(generatedPassword).toBeTruthy();

    // 4) Tenant login in a fresh context
    const tenantContext = await browser.newContext();
    const tenantPage = await tenantContext.newPage();
    await tenantPage.goto("/login");
    await tenantPage.getByLabel("Phone number").fill(tenantPhone);
    await tenantPage.getByLabel("Password").fill(generatedPassword!);
    await tenantPage.getByRole("button", { name: "Sign in" }).click();

    // First login forces password change
    await expect(tenantPage).toHaveURL(/\/change-password/);
    const newPassword = `NewPass!${suffix}a`;
    await tenantPage.getByLabel("Current password").fill(generatedPassword!);
    await tenantPage.getByLabel("New password", { exact: true }).fill(newPassword);
    await tenantPage.getByLabel("Confirm new password").fill(newPassword);
    await tenantPage.getByRole("button", { name: "Update password" }).click();
    await expect(tenantPage).toHaveURL(/\/portal\/dashboard/);

    // 5) Tenant submits payment claim
    await tenantPage.goto("/portal/payments");
    await tenantPage.getByLabel("Amount paid").fill("12000");
    await tenantPage.getByLabel("Payment method").selectOption("MOBILE_WALLET");
    await tenantPage.getByLabel("Transaction ID / reference").fill(`TXN-${suffix}`);
    await tenantPage.getByRole("button", { name: "Submit payment claim" }).click();
    await expect(tenantPage.getByText("Payment claim submitted for admin confirmation")).toBeVisible();
    await expect(tenantPage.getByText("PENDING_CONFIRMATION").first()).toBeVisible();

    // 6) Admin approves the claim
    await page.goto("/admin/payments");
    const claimRow = page.locator("div", { hasText: `TXN-${suffix}` }).first();
    await expect(claimRow).toBeVisible();
    await claimRow.getByRole("button", { name: "Approve" }).click();

    // Claim should disappear from pending and show in confirmed history
    await expect(page.locator("div", { hasText: `TXN-${suffix}` }).getByText("PENDING_CONFIRMATION")).toHaveCount(0);
    await expect(page.getByText("Recent payments")).toBeVisible();

    // Tenant sees confirmed status on refresh
    await tenantPage.reload();
    await expect(tenantPage.getByText("CONFIRMED").first()).toBeVisible();

    await tenantContext.close();
  });
});
