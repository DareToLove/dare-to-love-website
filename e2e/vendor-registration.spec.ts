import { test, expect } from "@playwright/test";

/**
 * Public partner application + the split sign-ins. Nothing here creates an
 * account: a successful submission would leave a real Supabase user behind, so
 * the happy path stops at client-side validation and the error states.
 *
 * Typing into the form does trip the draft autosave, which writes to the shared
 * database, so anything this file leaves behind is cleaned up afterwards.
 */
const E2E_BUSINESS = "Bolton Paddle Co.";

test.afterAll(async () => {
  // Playwright does not read .env the way Next does, so the connection string
  // is loaded here. Best-effort: without it (CI with no secrets) the rows age
  // out on their own after DRAFT_RETENTION_DAYS.
  const { readFileSync, existsSync } = await import("fs");
  const { resolve } = await import("path");
  for (const file of [".env.local", ".env"]) {
    const path = resolve(process.cwd(), file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
    }
  }
  if (!process.env.DATABASE_URL) return;

  const { sexec, scriptMysql } = await import("../scripts/mysql");
  await sexec(`DELETE FROM dtl_vendor_application_drafts WHERE businessName = ?`, [E2E_BUSINESS]);
  await scriptMysql().end();
});

test("partners page links to the application and the partner sign-in", async ({ page }) => {
  await page.goto("/partners");
  await expect(page.getByRole("link", { name: "Apply to join" })).toBeVisible();
  await page.getByRole("link", { name: "Apply to join" }).click();
  await expect(page).toHaveURL(/\/partners\/join/);
  await expect(page.getByRole("heading", { name: /become a partner/i })).toBeVisible();
});

test("application form rejects mismatched passwords", async ({ page }) => {
  await page.goto("/partners/join");
  const form = page.locator("form").first();

  await form.getByLabel("Business name").fill(E2E_BUSINESS);
  await form.getByLabel("Type of service you provide").selectOption("Sports equipment & apparel");
  await form.getByLabel("Your name").fill("Jamie Lee");
  await form.getByLabel("Business phone").fill("905-555-0142");
  await form.getByLabel("Email (this is your sign-in)").fill(`e2e-${Date.now()}@example.com`);
  await form.getByLabel("Business address").fill("12 King St W, Bolton, ON L7E 1C7");
  await form.getByLabel("Areas you serve").fill("Bolton, Caledon");
  await form.getByLabel("What does your business do?").fill("We string paddles in Bolton.");
  await form.getByLabel("Password", { exact: true }).fill("goodpass1");
  await form.getByLabel("Confirm password").fill("goodpass2");
  await form.getByRole("button", { name: "Send application" }).click();

  await expect(page.getByText(/passwords don't match/i)).toBeVisible({ timeout: 15_000 });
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
