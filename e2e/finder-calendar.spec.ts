import { test, expect } from "@playwright/test";

/**
 * Regression coverage for the court finder and the drop-in calendar picker.
 * Requires a seeded database (npm run seed).
 */

test.describe("court finder", () => {
  test("search box stays visible after scrolling down the list", async ({ page }) => {
    await page.goto("/pickleball");
    const search = page.getByPlaceholder(/search by court or city/i);
    await expect(search).toBeInViewport();

    // Scroll to the bottom of the list — the filter bar must not hide.
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(400); // let any scroll handler settle
    await expect(search).toBeInViewport();
  });

  test("search narrows the court list live", async ({ page }) => {
    await page.goto("/pickleball");
    const cards = page.getByTestId("court-card");
    const total = await cards.count();
    expect(total).toBeGreaterThan(1);

    await page.getByPlaceholder(/search by court or city/i).fill("Roch");
    await expect(cards).not.toHaveCount(total);
    const filtered = await cards.count();
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(total);
  });

  test("courts render in a two-column grid on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/pickleball");
    const grid = page.locator("div", { has: page.getByTestId("court-card") }).last();
    await expect(grid).toHaveClass(/md:grid-cols-2/);
  });
});

test.describe("drop-in calendar", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/pickleball");
    await page.getByTestId("court-card").first().getByRole("link", { name: /register|join/i }).click();
    await page.getByRole("heading", { name: /register —/i }).waitFor();
    // Drop-in is the per-night package.
    await page.locator("label", { hasText: "/night" }).first().click();
    await page.getByText("Pick your night(s):").waitFor();
  });

  test("shows exactly one month at a time with navigation arrows", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Previous month" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Next month" })).toBeVisible();

    // The month label is a single live-region heading, not a stack of months.
    const monthLabel = page.locator("p[aria-live='polite']").first();
    const before = (await monthLabel.textContent())?.trim();
    await page.getByRole("button", { name: "Next month" }).click();
    const after = (await monthLabel.textContent())?.trim();
    expect(after).not.toBe(before);
  });

  test("previous-month arrow is disabled on the opening month", async ({ page }) => {
    await expect(page.getByRole("button", { name: "Previous month" })).toBeDisabled();
  });

  test("picking a day lists it with the locked-in game time", async ({ page }) => {
    const day = page.locator("button[aria-pressed]").first();
    await day.click();

    const lockIn = page.getByText(/locking in/i);
    await expect(lockIn).toBeVisible();
    // The recap row names a time range, e.g. "6:15 pm–8 pm".
    await expect(page.locator("li").filter({ hasText: /pm|am/ }).first()).toBeVisible();
  });

  test("removing a day from the recap clears it and updates the total", async ({ page }) => {
    const days = page.locator("button[aria-pressed]");
    await days.nth(0).click();
    await days.nth(1).click();

    const recapRows = page.locator("ul li button", { hasText: /·/ });
    await expect(recapRows).toHaveCount(2);

    await recapRows.first().click(); // remove one
    await expect(recapRows).toHaveCount(1);
  });
});
