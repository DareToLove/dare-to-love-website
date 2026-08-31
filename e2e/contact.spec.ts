import { test, expect } from "@playwright/test";

/**
 * The contact form.
 *
 * Deliberately no test of a genuine successful send. A real submission goes
 * through Resend with the club's own verified domain and the address in
 * ADMIN_NOTIFY_EMAIL, both of which are set in .env on a dev machine - so a
 * green test run would put junk in the club's inbox every time. The honeypot
 * path exercises the same redirect without sending anything, and the
 * validation rules themselves are covered exactly in
 * src/lib/contact-inquiry.test.ts.
 */

const fill = async (
  page: import("@playwright/test").Page,
  over: Partial<Record<"name" | "email" | "phone" | "message", string>> = {}
) => {
  await page.getByLabel("Your name").fill(over.name ?? "Jane Doe");
  await page.getByLabel("Email", { exact: true }).fill(over.email ?? "jane@example.com");
  if (over.phone) await page.getByLabel(/^Phone/).fill(over.phone);
  await page.getByLabel("What is your question about?").selectOption("Pickleball sessions");
  await page
    .getByLabel("Your message")
    .fill(over.message ?? "Which nights are open for a beginner in Bolton?");
};

test("the form asks for a message long enough to answer", async ({ page }) => {
  await page.goto("/contact");
  await fill(page, { message: "hi" });
  await page.getByRole("button", { name: "Send message" }).click();

  // Scoped to the form: getByRole("alert") on its own also matches Next's
  // route announcer, and strict mode then fails on two matches.
  await expect(page.locator("form").getByRole("alert")).toContainText(/tell us a little more/i);
  await expect(page).toHaveURL(/\/contact/);
});

test("a half-typed phone number is rejected rather than chased", async ({ page }) => {
  await page.goto("/contact");
  await fill(page, { phone: "416-555" });
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page.locator("form").getByRole("alert")).toContainText(/phone number/i);
});

test("a rejected submission keeps everything already typed", async ({ page }) => {
  const essay =
    "I played years ago and would like to start again, but I am not sure which night suits a beginner in Bolton or whether paddles are provided.";

  await page.goto("/contact");
  await fill(page, { phone: "416-555", message: essay });
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  // The whole point of holding form state instead of redirecting: retyping a
  // long message is where the question gets abandoned rather than resent.
  await expect(page.getByLabel("Your message")).toHaveValue(essay);
  await expect(page.getByLabel("Your name")).toHaveValue("Jane Doe");
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("jane@example.com");
  await expect(page.getByLabel("What is your question about?")).toHaveValue("Pickleball sessions");
});

test("a bot that fills the honeypot is thanked and sends nothing", async ({ page }) => {
  await page.goto("/contact");
  await fill(page);
  // The field is display:none, so it has to be set the way a bot would - by
  // scripting the value, not by typing into it.
  await page.locator('input[name="company_url"]').evaluate((el) => {
    (el as HTMLInputElement).value = "https://spam.example.com";
  });
  await page.getByRole("button", { name: "Send message" }).click();

  await expect(page).toHaveURL(/\/thank-you$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/we have your message/i);
});

test("the thank-you page promises the same turnaround as the form", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByText(/We reply within 1-2 business days/i).first()).toBeVisible();

  await page.goto("/thank-you");
  await expect(page.getByText(/1-2 business days/i).first()).toBeVisible();
});

test("common questions are readable and reachable from the nav", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation").getByRole("link", { name: "FAQ" }).first().click();

  await expect(page).toHaveURL(/\/faq$/);
  await expect(page.getByRole("heading", { name: /before you register/i })).toBeVisible();
  // Answers are visible without a click - the audience skews 50+ and a page of
  // collapsed headings hides the very answers it exists to give.
  await expect(page.getByText(/Two ways: by credit or debit card/i)).toBeVisible();
});

test("a dead link lands on the club's own 404, not a bare one", async ({ page }) => {
  const response = await page.goto("/pickleball/this-court-is-gone");
  expect(response?.status()).toBe(404);

  await expect(page.getByRole("heading", { level: 1 })).toContainText(/left the court/i);
  // The header and footer come with it: this page's whole job is sending a
  // lost visitor somewhere useful.
  await expect(page.getByRole("navigation").first()).toBeVisible();
  await expect(page.getByRole("contentinfo")).toBeVisible();
});
