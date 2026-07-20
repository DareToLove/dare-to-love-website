import { test, expect } from "@playwright/test";

/**
 * Requires a seeded database (npm run seed) and env keys in .env.local.
 */
test("register for pickleball via etransfer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Play Pickleball" }).first().click();
  await expect(page.getByRole("heading", { name: /play pickleball/i })).toBeVisible();

  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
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
  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();

  await page.getByLabel("First name").fill("NoEmail");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Phone").fill("416-555-0111");
  await page.getByLabel("Age group").selectOption("50-64");
  await page.getByLabel("Skill level").selectOption({ index: 1 });
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  // Scoped to the form: Next's route announcer is also role="alert".
  await expect(page.locator("form").getByRole("alert")).toContainText(/email/i);
  await expect(page.getByLabel("First name")).toHaveValue("NoEmail");
});

test("day filter narrows the court list", async ({ page }) => {
  await page.goto("/pickleball");
  const cards = page.getByTestId("court-card");
  const total = await cards.count();
  expect(total).toBeGreaterThan(0);

  const dayGroup = page.getByRole("group", { name: "Filter by day" });
  if (!(await dayGroup.isVisible().catch(() => false))) test.skip(true, "seed data has a single play day");

  await dayGroup.getByRole("button").nth(1).click(); // first specific day
  // The day pills only render when 2+ distinct days exist, so picking a single
  // day must strictly drop the other days' cards.
  await expect(cards).not.toHaveCount(total);
  const filtered = await cards.count();
  expect(filtered).toBeGreaterThan(0);
  expect(filtered).toBeLessThan(total);
  await expect(page.getByTestId("results-count")).toContainText(`${filtered} court`);
});

test("booking summary shows court info and live total", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();

  const summary = page.getByTestId("booking-summary");
  const totalLine = summary.getByText(/^total:/i);
  await expect(totalLine).toContainText("$"); // default package preselected

  const radios = page.getByRole("radio");
  if ((await radios.count()) < 2) test.skip(true, "session offers a single package");

  // Switching package must recompute the total, not just re-render the label.
  const before = (await totalLine.textContent())?.trim() ?? "";
  await radios.nth(1).check();
  await expect(totalLine).not.toHaveText(before);
  await expect(totalLine).toContainText("$");
});
