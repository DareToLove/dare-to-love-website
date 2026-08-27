import { test, expect } from "@playwright/test";

/** Partner recruitment is open again as of 2026-08-27. */
test("partners page is public and invites applications", async ({ page }) => {
  const response = await page.goto("/partners");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: /community partners/i })).toBeVisible();
  await expect(page.getByRole("link", { name: "Apply to join" })).toBeVisible();
});

test("the partner application form is reachable", async ({ page }) => {
  const response = await page.goto("/partners/join");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("button", { name: "Send application" })).toBeVisible();
});

test("the partners link is back in the site navigation", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('a[href="/partners"]').first()).toHaveCount(1);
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
