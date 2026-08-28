import { expect, test } from "@playwright/test";

test("player login defaults to password and signup owns the email-code flow", async ({ page }) => {
  await page.goto("/account/login");

  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /email me a code/i })).toHaveCount(0);

  await page.getByRole("link", { name: /sign up with email code/i }).click();
  await expect(page).toHaveURL(/\/account\/signup$/);
  await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /email me a code/i })).toBeVisible();
  await expect(page.getByText(/there is no email link to click/i)).toBeVisible();
});
