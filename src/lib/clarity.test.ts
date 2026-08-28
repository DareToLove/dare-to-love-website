import { describe, expect, it } from "vitest";
import { isClaritySensitivePath } from "./clarity";

describe("isClaritySensitivePath", () => {
  it.each([
    "/account",
    "/account/login",
    "/account/verify",
    "/auth/email-link",
    "/register/confirmed",
    "/register/confirmed/bearer-token",
  ])("blocks Clarity on %s", (pathname) => {
    expect(isClaritySensitivePath(pathname)).toBe(true);
  });

  it.each(["/", "/register", "/register/confirmation", "/accounting"])(
    "keeps public analytics available on %s",
    (pathname) => {
      expect(isClaritySensitivePath(pathname)).toBe(false);
    }
  );
});
