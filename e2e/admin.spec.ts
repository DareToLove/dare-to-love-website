import { test, expect } from "@playwright/test";

/**
 * Requires env vars E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD for a seeded admin user.
 */
const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;

test.skip(!email || !password, "E2E admin credentials not configured");

test("admin can sign in, see rosters, and manage registrations", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);

  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: /rosters/i })).toBeVisible({ timeout: 15_000 });

  await page.getByRole("link", { name: "Registrations" }).click();
  await expect(page.getByRole("heading", { name: /registrations/i })).toBeVisible();

  const markPaid = page.getByRole("button", { name: "Mark paid" }).first();
  if (await markPaid.isVisible().catch(() => false)) {
    page.once("dialog", (d) => d.accept());
    await markPaid.click();
    await expect(page.getByText("Paid").first()).toBeVisible();
  }
});
