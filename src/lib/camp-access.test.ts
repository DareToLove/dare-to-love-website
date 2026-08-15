import { describe, expect, it } from "vitest";
import {
  DEFAULT_LOCK_IN_CODE,
  isValidAccessCode,
  lockInCode,
  normalizeAccessCode,
} from "./camp-access";

describe("normalizeAccessCode", () => {
  it("ignores case and surrounding whitespace", () => {
    expect(normalizeAccessCode("  dtl2027 ")).toBe("DTL2027");
  });

  it("treats a missing code as empty", () => {
    expect(normalizeAccessCode(undefined)).toBe("");
    expect(normalizeAccessCode(null)).toBe("");
  });

  it("treats repeated query values as invalid", () => {
    expect(normalizeAccessCode(["DTL2027", "anything"])).toBe("");
  });
});

describe("isValidAccessCode", () => {
  it("accepts the code however it was typed", () => {
    expect(isValidAccessCode("dtl2027", "DTL2027")).toBe(true);
    expect(isValidAccessCode(" DTL2027 ", "DTL2027")).toBe(true);
  });

  it("rejects a wrong code, a blank one and a missing one", () => {
    expect(isValidAccessCode("DTL2026", "DTL2027")).toBe(false);
    expect(isValidAccessCode("", "DTL2027")).toBe(false);
    expect(isValidAccessCode(undefined, "DTL2027")).toBe(false);
    expect(isValidAccessCode(["DTL2027", "anything"], "DTL2027")).toBe(false);
  });

  // Otherwise a deployment with the code blanked out would let everyone in.
  it("rejects everything when no code is configured", () => {
    expect(isValidAccessCode("", "")).toBe(false);
    expect(isValidAccessCode("anything", "  ")).toBe(false);
  });
});

describe("lockInCode", () => {
  it("uses the environment code when one is set", () => {
    expect(lockInCode({ CAMP_LOCK_IN_CODE: " camp27 " } as NodeJS.ProcessEnv)).toBe("CAMP27");
  });

  it("falls back to the built-in code rather than locking everyone out", () => {
    expect(lockInCode({} as NodeJS.ProcessEnv)).toBe(DEFAULT_LOCK_IN_CODE);
    expect(lockInCode({ CAMP_LOCK_IN_CODE: "   " } as NodeJS.ProcessEnv)).toBe(
      DEFAULT_LOCK_IN_CODE
    );
  });
});
