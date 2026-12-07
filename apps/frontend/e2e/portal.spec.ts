import { test, expect } from "@playwright/test";
test("anonymous browser sees only sign in",async({page})=>{await page.goto("/");await expect(page.getByRole("heading",{name:"Welcome back"})).toBeVisible();await expect(page.getByRole("navigation")).toHaveCount(0);});
test("synthetic patient can sign in, view own appointments and sign out",async({page})=>{
  const password=process.env.MEDICORE_E2E_PASSWORD;test.skip(!password,"Set MEDICORE_E2E_PASSWORD locally for the live API test");
  await page.goto("/");await page.getByLabel("Email address").fill("patient1@medicore.example");await page.getByLabel("Password").fill(password!);await page.getByRole("button",{name:"Sign in"}).click();await expect(page.getByRole("navigation")).toBeVisible();await expect(page.getByRole("heading",{name:"Appointments",exact:true,level:2})).toBeVisible();await expect(page.getByRole("button",{name:"Staff",exact:true})).toHaveCount(0);await page.getByRole("button",{name:"Sign out"}).click();await expect(page.getByRole("heading",{name:"Welcome back"})).toBeVisible();
});
