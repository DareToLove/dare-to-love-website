import { test, expect } from "@playwright/test";

/**
 * A private group's court: the link opens it, nothing else does.
 *
 * Requires a seeded database with migration 0030 applied, plus
 * E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD for a seeded admin user.
 *
 * The test makes a session private, checks both sides of the gate, and puts it
 * back on public sale before it finishes. Leaving a location private would take
 * it off sale for every later run of the suite - and, on anything but a
 * throwaway database, for real members.
 *
 * Both assertions key on the payment buttons, which are the only thing on the
 * page that exists if and only if the registration form does. An earlier
 * version looked for a button named /Register/ and would have passed whether or
 * not the form was there, because no such button exists on a paid session.
 */
const email = process.env.E2E_ADMIN_EMAIL;
const password = process.env.E2E_ADMIN_PASSWORD;

test.skip(!email || !password, "E2E admin credentials not configured");

/** Present only when the registration form rendered. */
const PAYMENT_BUTTONS = /Pay by card|Pay by Interac e-Transfer|Register for free/;

test("a gated court opens for the group's link and for nobody else", async ({ page }) => {
  await page.goto("/admin/ambassadors");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.goto("/admin/ambassadors");
  await expect(
    page.getByRole("heading", { name: /ambassadors and private courts/i })
  ).toBeVisible({ timeout: 15_000 });

  // The list sorts private courts to the top, so "the first row" could be a
  // court some other group already has. A row reading Public is one this test
  // may take over - and its Access cell is the only place that word appears.
  await page
    .getByRole("row")
    .filter({ hasText: "Public" })
    .first()
    .getByRole("link")
    .click();

  // Every later assertion names the court this test made private, and the
  // panel's own URL is where its id is.
  await expect(page).toHaveURL(/\/admin\/ambassadors\?session=\d+/);
  const sessionId = new URL(page.url()).searchParams.get("session")!;

  await page.getByLabel("Group name").fill("E2E group");
  await page.getByRole("button", { name: "Make this court private" }).click();

  const link = page.getByText(new RegExp(`/register/${sessionId}\\?k=[0-9a-f]{64}`));
  await expect(link).toBeVisible();
  const shareUrl = (await link.textContent())!.trim();
  const sharePath = shareUrl.slice(shareUrl.indexOf("/register/"));
  const barePath = `/register/${sessionId}`;

  // Without the link: the notice, and no form. Signed in as an admin here,
  // which is the point - the gate is about the link, not about privilege.
  await page.goto(barePath);
  await expect(page.getByText(/booked by a private group/i)).toBeVisible();
  await expect(page.getByRole("button", { name: PAYMENT_BUTTONS })).toHaveCount(0);

  // A wrong token of the right shape is refused the same way, so the check is
  // the value and not merely the presence of a parameter.
  await page.goto(`${barePath}?k=${"0".repeat(64)}`);
  await expect(page.getByText(/booked by a private group/i)).toBeVisible();
  await expect(page.getByRole("button", { name: PAYMENT_BUTTONS })).toHaveCount(0);

  // With the link: the ordinary registration page.
  await page.goto(sharePath);
  await expect(page.getByText(/booked by/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: PAYMENT_BUTTONS }).first()).toBeVisible();

  // Put it back, so the suite leaves the schedule as it found it. Straight to
  // the court's own panel: the list would need the row found all over again.
  await page.goto(`/admin/ambassadors?session=${sessionId}`);
  await page.getByRole("button", { name: "Make public again" }).click();
  await expect(page.getByRole("button", { name: "Make this court private" })).toBeVisible();
  await expect(page.getByText(new RegExp(`/register/${sessionId}\\?k=`))).toHaveCount(0);
});
