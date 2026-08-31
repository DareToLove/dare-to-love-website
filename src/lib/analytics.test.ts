import { describe, expect, it } from "vitest";
import { isAnalyticsSensitivePath } from "./analytics";

describe("isAnalyticsSensitivePath", () => {
  it.each([
    "/account",
    "/account/login",
    "/account/verify",
    "/auth/email-link",
    "/register/confirmed",
    "/register/confirmed/bearer-token",
  ])("blocks Clarity on %s", (pathname) => {
    expect(isAnalyticsSensitivePath(pathname)).toBe(true);
  });

  it.each(["/", "/register", "/register/confirmation", "/accounting"])(
    "keeps public analytics available on %s",
    (pathname) => {
      expect(isAnalyticsSensitivePath(pathname)).toBe(false);
    }
  );
});
