import { describe, expect, it } from "vitest";
import { accountLink, ACCOUNT_HINT_COOKIE, hasAccountHint } from "./account-hint";

describe("hasAccountHint", () => {
  it("finds the crumb among other cookies", () => {
    expect(hasAccountHint(`foo=bar; ${ACCOUNT_HINT_COOKIE}=1; baz=qux`)).toBe(true);
  });

  it("is false when nobody has signed in on this browser", () => {
    expect(hasAccountHint("foo=bar")).toBe(false);
    expect(hasAccountHint("")).toBe(false);
    expect(hasAccountHint(null)).toBe(false);
  });

  it("is not fooled by the name appearing inside another cookie's value", () => {
    // Matching on the whole string would read this as signed in.
    expect(hasAccountHint(`other=${ACCOUNT_HINT_COOKIE}=1`)).toBe(false);
  });

  it("ignores a cleared crumb rather than reading any value as yes", () => {
    expect(hasAccountHint(`${ACCOUNT_HINT_COOKIE}=`)).toBe(false);
    expect(hasAccountHint(`${ACCOUNT_HINT_COOKIE}=0`)).toBe(false);
  });
});

describe("accountLink", () => {
  it("sends a signed-in player to their account", () => {
    expect(accountLink(true)).toEqual({ href: "/account", label: "My Account" });
  });

  it("sends everybody else to the door", () => {
    expect(accountLink(false)).toEqual({ href: "/account/login", label: "Login" });
  });
});
