import { test, expect } from "@playwright/test";

test("public responses include the production security headers", async ({ request }) => {
  const response = await request.get("/");
  expect(response.ok()).toBe(true);

  const headers = response.headers();
  expect(headers["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("geolocation=(self)");
  // Public pages stay indexable; only the staff and partner areas are excluded,
  // which the next test covers.
  expect(headers["x-robots-tag"]).toBeUndefined();
});

test("staff, partner and player areas are kept out of search results", async ({ request }) => {
  // The auth check in requireRole() is the real control. This guards the header
  // that stops /admin/login - unlisted rather than secret - from being indexed,
  // and the route pattern that has to match the bare path as well as the ones
  // beneath it.
  for (const path of [
    "/admin",
    "/admin/login",
    "/vendor",
    "/vendor/login",
    "/account",
    "/account/login",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
  }
});

test("member data is unreachable without signing in", async ({ request }) => {
  // requireRole() is the control the noindex header only supplements. These three
  // hold the member list and the audit trail of who read it, so a regression in
  // the layout guard has to fail a test rather than quietly serve them.
  for (const path of ["/admin/security", "/admin/registrations", "/admin/members"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers()["location"], path).toContain("/admin/login");
  }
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
