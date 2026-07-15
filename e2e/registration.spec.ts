import { test, expect } from "@playwright/test";

/**
 * Requires a seeded database (npm run seed) and env keys in .env.local.
 */
test("register for pickleball via etransfer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Play Pickleball" }).first().click();
  await expect(page.getByRole("heading", { name: /play pickleball/i })).toBeVisible();

  await page.getByRole("link", { name: "Register" }).first().click();
  await expect(page.getByRole("heading", { name: /register —/i })).toBeVisible();

  // Season package is selected by default; fill personal details.
  await page.getByLabel("First name").fill("Playwright");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  await page.getByLabel("Phone").fill("416-555-0100");
  await page.getByLabel("Age group").selectOption("65plus");
  await page.getByLabel("Skill level").selectOption({ index: 3 });
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();

  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  await expect(page.getByText(/one step left/i)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/DTL-[A-Z2-9]{6}/)).toBeVisible();
});

test("missing email keeps entered data and shows error", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByRole("link", { name: "Register" }).first().click();

  await page.getByLabel("First name").fill("NoEmail");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Phone").fill("416-555-0111");
  await page.getByLabel("Age group").selectOption("50-64");
  await page.getByLabel("Skill level").selectOption({ index: 1 });
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  await expect(page.getByRole("alert")).toContainText(/email/i);
  await expect(page.getByLabel("First name")).toHaveValue("NoEmail");
});
