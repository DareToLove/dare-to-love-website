import { test, expect } from "@playwright/test";

test("public responses include the production security headers", async ({ request }) => {
  const response = await request.get("/");
  expect(response.ok()).toBe(true);

  const headers = response.headers();
  expect(headers["strict-transport-security"]).toBe("max-age=31536000");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("geolocation=(self)");
});

test("the club favicon is served as an icon", async ({ request }) => {
  const response = await request.get("/favicon.ico");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("image/x-icon");
  expect((await response.body()).byteLength).toBeGreaterThan(1_000);
});

test("mobile navigation reaches the program pages", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await page.getByRole("button", { name: "Open menu" }).click();
  const navigation = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(navigation).toBeVisible();
  await navigation.getByRole("link", { name: "Pickleball", exact: true }).click();

  await expect(page).toHaveURL(/\/pickleball$/);
  await expect(page.getByRole("heading", { name: "Find a court and play" })).toBeVisible();
});
