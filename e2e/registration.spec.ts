import { test, expect, type Page } from "@playwright/test";

/** Named month, typed day and year; the age group is derived from the three. */
async function fillDob(page: Page, year: string, month: string, day: string) {
  await page.getByLabel("Month", { exact: true }).selectOption(month);
  await page.getByLabel("Day", { exact: true }).fill(day);
  await page.getByLabel("Year", { exact: true }).fill(year);
}

/**
 * The skill picker is a combobox, not a <select>: open it and click a level.
 * Scoped to its own listbox - the month <select> on the same page contributes
 * a dozen role="option" nodes of its own, and they are never visible.
 */
async function pickSkillLevel(page: Page, level: string) {
  await page.getByRole("combobox", { name: "Skill level" }).click();
  await page.getByRole("listbox", { name: "Skill level" }).getByRole("option", { name: level }).click();
}

/**
 * Step 3. Required of everyone since 2026-08-19, so every path that submits has
 * to fill it. The player's own number is rejected, hence a different one here.
 */
async function fillEmergency(page: Page) {
  await page.getByLabel("Contact name").fill("Alex Tester");
  await page.getByLabel("Contact phone").fill("416-555-0188");
  await page.getByLabel("How are they related to you?").fill("Spouse");
}

/**
 * Requires a seeded database (npm run seed) and env keys in .env.local.
 */
test("numeric confirmation IDs are not public receipts", async ({ page }) => {
  const response = await page.goto("/register/confirmed/1");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
});

test("register for pickleball via etransfer", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Play Pickleball" }).first().click();
  await expect(page.getByRole("heading", { name: /play pickleball/i })).toBeVisible();

  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  await expect(page.getByRole("heading", { name: /register:/i })).toBeVisible();

  // Season package is selected by default; fill personal details.
  await page.getByLabel("First name").fill("Playwright");
  await page.getByLabel("Last name").fill("Tester");
  await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  // exact: the emergency block adds a "Contact phone" label, and getByLabel
  // substring-matches by default - "Phone" would match both and fail strict mode.
  await page.getByLabel("Phone", { exact: true }).fill("416-555-0100");
  await fillDob(page, "1955", "04", "19");
  await pickSkillLevel(page, "Novice (3.0 - 3.25)");
  await fillEmergency(page);
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();

  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  await expect(page).toHaveURL(/\/register\/confirmed\/[a-f0-9]{64}$/);
  await expect(page.getByText(/one step left/i)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/DTL-[A-Z2-9]{6}/)).toBeVisible();
});

test("missing email keeps entered data and shows error", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();

  await page.getByLabel("First name").fill("NoEmail");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Phone", { exact: true }).fill("416-555-0111");
  await fillDob(page, "1968", "07", "03");
  await pickSkillLevel(page, "Beginner (1.0 - 2.0)");
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  // Scoped to the form: Next's route announcer is also role="alert".
  await expect(page.locator("form").getByRole("alert")).toContainText(/email/i);
  await expect(page.getByLabel("First name")).toHaveValue("NoEmail");
});

test("an emergency contact is required to register", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  await page.getByRole("heading", { name: /register:/i }).waitFor();

  await page.getByLabel("First name").fill("NoContact");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  await page.getByLabel("Phone", { exact: true }).fill("416-555-0122");
  await fillDob(page, "1962", "11", "08");
  await pickSkillLevel(page, "Beginner (1.0 - 2.0)");
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  // Scoped to the form: Next's route announcer is also role="alert".
  await expect(page.locator("form").getByRole("alert")).toContainText(/emergency contact/i);
});

test("an emergency contact cannot be the player's own number", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByTestId("court-card").first().getByRole("link", { name: "Register" }).click();
  await page.getByRole("heading", { name: /register:/i }).waitFor();

  await page.getByLabel("First name").fill("SameNumber");
  await page.getByLabel("Last name").fill("Person");
  await page.getByLabel("Email").fill(`e2e+${Date.now()}@example.com`);
  await page.getByLabel("Phone", { exact: true }).fill("416-555-0133");
  await fillDob(page, "1971", "02", "14");
  await pickSkillLevel(page, "Beginner (1.0 - 2.0)");
  await page.getByLabel("Contact name").fill("Themselves");
  // Same number, punctuated differently - the check compares digits only.
  await page.getByLabel("Contact phone").fill("(416) 555 0133");
  await page.getByLabel("How are they related to you?").fill("Self");
  await page.getByRole("checkbox", { name: /I have read the waiver/i }).check();
  await page.getByRole("button", { name: /pay by interac e-transfer/i }).click();

  await expect(page.locator("form").getByRole("alert")).toContainText(/different phone number/i);
});

test("a drop-in code takes a night off the total", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByTestId("court-card").first().getByRole("link", { name: /register|join/i }).click();
  await page.getByRole("heading", { name: /register:/i }).waitFor();

  // Drop-in is the per-night package.
  await page.locator("label", { hasText: "/night" }).first().click();
  await page.getByText("Pick your night(s):").waitFor();

  // Night tiles are the only toggle buttons on the page.
  await page.locator('button[aria-pressed="false"]').first().click();

  const totalLine = page.getByTestId("booking-summary").getByText(/^total:/i);
  await expect(totalLine).not.toHaveText(/^total: \$0\b/i);

  await page.getByLabel(/have a code/i).fill("testnight");
  // The page has a second "Apply" for promo codes, so match the accessible name.
  await page.getByRole("button", { name: "Apply drop-in code" }).click();

  await expect(page.getByText(/TESTNIGHT applied/i)).toBeVisible({ timeout: 15_000 });
  await expect(totalLine).toHaveText(/^total: \$0\b/i);
  await expect(page.getByRole("button", { name: /register for free/i })).toBeVisible();
});

test("picking a night holds the spot and says for how long", async ({ page }) => {
  await page.goto("/pickleball");
  await page.getByTestId("court-card").first().getByRole("link", { name: /register|join/i }).click();
  await page.getByRole("heading", { name: /register:/i }).waitFor();

  // Nothing is held while someone is only looking at packages.
  await expect(page.getByText(/your spot is being held/i)).toHaveCount(0);

  await page.locator("label", { hasText: "/night" }).first().click();
  await page.getByText("Pick your night(s):").waitFor();
  await page.locator('button[aria-pressed="false"]').first().click();

  // 10:00 counts down, so match the minutes rather than the exact second.
  await expect(page.getByText(/your spot is being held for \d+:\d\d/i)).toBeVisible({ timeout: 15_000 });
});

test("day filter narrows the court list", async ({ page }) => {
  await page.goto("/pickleball");
  const cards = page.getByTestId("court-card");
  const total = await cards.count();
  expect(total).toBeGreaterThan(0);

  // The filter pills start folded away, so open them before looking for one.
  await page.getByRole("button", { name: "Filters" }).click();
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
  // Wait for the page itself before asserting on what is inside it, as the
  // other tests here do: a dev-server render of this route can outlast the 5s
  // expect timeout on its own, and the failure then reads as a missing total.
  await page.getByRole("heading", { name: /register:/i }).waitFor();

  const summary = page.getByTestId("booking-summary");
  const totalLine = summary.getByText(/^total:/i);
  await expect(totalLine).toContainText("$"); // default package preselected

  const radios = page.getByRole("radio");
  if ((await radios.count()) < 2) test.skip(true, "session offers a single package");

  // Switching package must change what the summary says, not just re-render the
  // label. Most sessions sell a season price plus a per-night drop-in, and a
  // per-night package deliberately hides the total until nights are picked -
  // "$0" would read as a finished price rather than "nothing chosen yet". So
  // either outcome is correct; what must not happen is the same total standing.
  const before = (await totalLine.textContent())?.trim() ?? "";
  await radios.nth(1).check();

  const perNightPrompt = summary.getByText(/pick your night/i);
  await expect(totalLine.or(perNightPrompt).first()).toBeVisible();
  if (await totalLine.isVisible().catch(() => false)) {
    await expect(totalLine).not.toHaveText(before);
    await expect(totalLine).toContainText("$");
  } else {
    await expect(perNightPrompt).toBeVisible();
  }
});
