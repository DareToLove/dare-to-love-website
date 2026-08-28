import { expect, test } from "@playwright/test";

test("expired Supabase email links recover without leaving raw auth data in the URL", async ({
  page,
}) => {
  await page.goto(
    "/auth/email-link?error=access_denied&error_code=otp_expired&error_description=expired#access_token=discard-me"
  );

  await expect(page.getByRole("heading", { name: /email link cannot be used/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /request a new code/i })).toHaveAttribute(
    "href",
    "/account/login"
  );
  await expect(page).toHaveURL(/\/auth\/email-link$/);
});
