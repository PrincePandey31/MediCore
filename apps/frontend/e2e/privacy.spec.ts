import { test, expect } from "@playwright/test";

const scenarios = [
  { email: "patient1@medicore.example", allowed: "My records", blocked: ["Staff", "Audit log", "Lab queue"] },
  { email: "receptionist@medicore.example", allowed: "Patients", blocked: ["My records", "Audit log", "Encounters"] },
  { email: "doctor@medicore.example", allowed: "Encounters", blocked: ["Staff", "Audit log", "Invoices"] },
  { email: "nurse@medicore.example", allowed: "Providers", blocked: ["Encounters", "Patients", "Lab queue"] },
  { email: "lab@medicore.example", allowed: "Lab queue", blocked: ["Patients", "Invoices", "Audit log"] },
  { email: "billing@medicore.example", allowed: "Invoices", blocked: ["Patients", "Encounters", "Lab queue"] },
  { email: "admin@medicore.example", allowed: "Audit log", blocked: ["My records", "Patients", "Encounters"] },
];
for (const scenario of scenarios) {
  test(`${scenario.email.split("@")[0]} navigation and session isolation`, async ({ page }) => {
    const password = process.env.MEDICORE_E2E_PASSWORD;
    test.skip(!password, "Set a local synthetic demo password");
    test.setTimeout(60000);
    await page.goto("/");
    await page.getByLabel("Email address").fill(scenario.email);
    await page.getByLabel("Password").fill(password!);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const nav = page.getByRole("navigation");
    await expect(nav).toBeVisible({ timeout: 20000 });
    await expect(nav.getByRole("button", { name: scenario.allowed, exact: true })).toBeVisible();
    for (const label of scenario.blocked) await expect(nav.getByRole("button", { name: label, exact: true })).toHaveCount(0);
    // The login route sets a refresh cookie; tokens should not be persisted in localStorage.
    expect(await page.evaluate(() => Object.keys(localStorage).filter(key => /token|session|password/i.test(key)))).toEqual([]);
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible({ timeout: 20000 });
    await expect(nav).toHaveCount(0);
    expect((await page.context().cookies()).filter(cookie => cookie.name === "medicore_refresh")).toEqual([]);
  });
}
