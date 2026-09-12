import { describe, expect, it } from "vitest";
import { dropinsOpenToPublic, gateVerdict, isGateToken, type GateAccess } from "./session-gate";

const TOKEN = "a".repeat(64);
const OTHER = "b".repeat(64);

function access(overrides: Partial<GateAccess> = {}): GateAccess {
  return {
    token: TOKEN,
    require_sign_in: false,
    require_allowlist: false,
    allow_dropins: false,
    ...overrides,
  };
}

describe("dropinsOpenToPublic", () => {
  it("lets a visitor with no link buy a night only when the club switched drop-ins on", () => {
    expect(dropinsOpenToPublic(access({ allow_dropins: true }), "needs_token")).toBe(true);
    expect(dropinsOpenToPublic(access(), "needs_token")).toBe(false);
    expect(dropinsOpenToPublic(null, "open")).toBe(false);
  });

  it("never downgrades a group member who failed a later check", () => {
    // They hold the link; what they are missing is an account or a place on
    // the allow list, and the notice for that is the right answer.
    expect(dropinsOpenToPublic(access({ allow_dropins: true }), "needs_signin")).toBe(false);
    expect(dropinsOpenToPublic(access({ allow_dropins: true }), "not_allowed")).toBe(false);
  });
});

describe("gateVerdict", () => {
  it("opens a session that has no access row", () => {
    // No row is the default and means public. Every session that existed before
    // gating was built is in this state, so this is the common case.
    expect(
      gateVerdict({ access: null, presented: null, signedIn: false, emailAllowed: null })
    ).toBe("open");
  });

  it("asks for the link when none was presented", () => {
    expect(
      gateVerdict({ access: access(), presented: null, signedIn: false, emailAllowed: null })
    ).toBe("needs_token");
  });

  it("asks for the link when the wrong one was presented", () => {
    expect(
      gateVerdict({ access: access(), presented: OTHER, signedIn: false, emailAllowed: null })
    ).toBe("needs_token");
  });

  it("opens on the right link alone when nothing else is required", () => {
    expect(
      gateVerdict({ access: access(), presented: TOKEN, signedIn: false, emailAllowed: null })
    ).toBe("open");
  });

  it("requires sign-in only when the ambassador asked for it", () => {
    const strict = access({ require_sign_in: true });

    expect(
      gateVerdict({ access: strict, presented: TOKEN, signedIn: false, emailAllowed: null })
    ).toBe("needs_signin");
    expect(
      gateVerdict({ access: strict, presented: TOKEN, signedIn: true, emailAllowed: null })
    ).toBe("open");
  });

  it("checks the link before the sign-in", () => {
    // Someone without the link is told about the link, not sent to make an
    // account they still would not get in with.
    expect(
      gateVerdict({
        access: access({ require_sign_in: true }),
        presented: null,
        signedIn: false,
        emailAllowed: null,
      })
    ).toBe("needs_token");
  });

  it("refuses an address that is not on the allow list", () => {
    expect(
      gateVerdict({
        access: access({ require_allowlist: true }),
        presented: TOKEN,
        signedIn: true,
        emailAllowed: false,
      })
    ).toBe("not_allowed");
  });

  it("admits an address that is on the allow list", () => {
    expect(
      gateVerdict({
        access: access({ require_allowlist: true }),
        presented: TOKEN,
        signedIn: true,
        emailAllowed: true,
      })
    ).toBe("open");
  });

  it("renders the page when the allow list applies but no address is known yet", () => {
    // A visitor who is not signed in has not told us an address, and the one
    // that matters is the one they type into the form. Rendering the page is
    // what lets them type it; the submit action re-checks and is the thing that
    // actually enforces this. Returning "not_allowed" here instead would lock
    // out every member of a group whose ambassador does not require sign-in.
    expect(
      gateVerdict({
        access: access({ require_allowlist: true }),
        presented: TOKEN,
        signedIn: false,
        emailAllowed: null,
      })
    ).toBe("open");
  });

  it("does not let a length difference decide the comparison", () => {
    expect(
      gateVerdict({ access: access(), presented: "a", signedIn: false, emailAllowed: null })
    ).toBe("needs_token");
    expect(
      gateVerdict({ access: access(), presented: TOKEN + "a", signedIn: false, emailAllowed: null })
    ).toBe("needs_token");
  });

  it("treats an empty stored token as ungated rather than as a match", () => {
    // Defensive: a row written wrong must never turn an empty query string into
    // a valid key.
    expect(
      gateVerdict({ access: access({ token: "" }), presented: "", signedIn: false, emailAllowed: null })
    ).toBe("needs_token");
  });
});

describe("isGateToken", () => {
  it("accepts what the database stores", () => {
    expect(isGateToken(TOKEN)).toBe(true);
    expect(isGateToken("0123456789abcdef".repeat(4))).toBe(true);
  });

  it("rejects anything else, so junk never reaches a query", () => {
    expect(isGateToken("")).toBe(false);
    expect(isGateToken("a".repeat(63))).toBe(false);
    expect(isGateToken("a".repeat(65))).toBe(false);
    expect(isGateToken("A".repeat(64))).toBe(false);
    expect(isGateToken("g".repeat(64))).toBe(false);
    expect(isGateToken(null)).toBe(false);
    expect(isGateToken(undefined)).toBe(false);
  });
});
