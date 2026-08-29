import { describe, expect, it } from "vitest";
import { CODE_LENGTH, isCodeShaped, normalizeCode, playerSignInMessage } from "./player-signin";

describe("normalizeCode", () => {
  it("strips the spaces and dashes people type into the code box", () => {
    expect(normalizeCode(" 1234 5678 ")).toBe("12345678");
    expect(normalizeCode("1234-5678")).toBe("12345678");
  });

  it("drops anything that is not a digit rather than failing the sign-in", () => {
    expect(normalizeCode("code: 12345678")).toBe("12345678");
  });
});

describe("isCodeShaped", () => {
  it("accepts a code of the right length", () => {
    expect(CODE_LENGTH).toBe(8);
    expect(isCodeShaped("12345678")).toBe(true);
  });

  it("refuses a short or empty code before Supabase is asked anything", () => {
    expect(isCodeShaped("1234567")).toBe(false);
    expect(isCodeShaped("")).toBe(false);
  });
});

describe("playerSignInMessage", () => {
  it("says nothing when nothing went wrong", () => {
    expect(playerSignInMessage(undefined, undefined)).toBeNull();
  });

  it("quotes a wait when the limit stopped them", () => {
    expect(playerSignInMessage("throttled", "600")).toContain("10 minutes");
  });

  it("tells a 60-year-old what to do next, not what the code did", () => {
    const message = playerSignInMessage("code", undefined);
    expect(message).toContain("Check the code");
    expect(message).not.toMatch(/token|otp|invalid|401/i);
  });

  it("tells a staff address which door to use instead of blaming the code", () => {
    // Reached only after the code itself was accepted. Repeating "check the
    // code" there is how somebody ends up requesting six codes that all work.
    const message = playerSignInMessage("staff", undefined);
    expect(message).toMatch(/staff/i);
    expect(message).not.toMatch(/check the code/i);
  });

  it("never confirms whether an address is known to the club", () => {
    // The sign-in page must not become a way of asking "does this person play
    // here?", so the failure message is the same either way.
    expect(playerSignInMessage("send", undefined)).not.toMatch(/no account|not found|unknown/i);
  });

  it("falls back to a plain message for a parameter someone typed by hand", () => {
    expect(playerSignInMessage("banana", undefined)).toBeTruthy();
  });
});
