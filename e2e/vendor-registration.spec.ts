import { test, expect } from "@playwright/test";

/** Partner recruitment is intentionally paused for launch. */
test("partners page is unavailable while recruitment is paused", async ({ page }) => {
  const response = await page.goto("/partners");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Apply to join" })).toHaveCount(0);
});

test("partner application is unavailable while recruitment is paused", async ({ page }) => {
  const response = await page.goto("/partners/join");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("button", { name: "Send application" })).toHaveCount(0);
});

test("partner sign-in page exists and rejects bad credentials", async ({ page }) => {
  await page.goto("/vendor/login");
  await expect(page.getByRole("heading", { name: /partner sign in/i })).toBeVisible();

  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();

  // Scoped by text: page.getByRole("alert") also matches Next's route announcer.
  await expect(page.getByText(/wrong email or password/i)).toBeVisible({ timeout: 15_000 });
});

test("signed-out vendor pages send you to the partner login, not the staff one", async ({ page }) => {
  await page.goto("/vendor");
  await expect(page).toHaveURL(/\/vendor\/login/);
});

test("no public page links to the staff sign-in", async ({ page }) => {
  for (const path of ["/", "/partners", "/partners/join", "/vendor/login"]) {
    await page.goto(path);
    await expect(page.locator('a[href*="/admin"]')).toHaveCount(0);
  }
});
