import { describe, expect, it } from "vitest";
import { isConfirmationToken, newConfirmationToken } from "./confirmation-token";

describe("confirmation tokens", () => {
  it("creates unique 256-bit URL-safe tokens", () => {
    const tokens = Array.from({ length: 32 }, () => newConfirmationToken());
    expect(new Set(tokens).size).toBe(tokens.length);
    expect(tokens.every(isConfirmationToken)).toBe(true);
  });

  it("rejects enumerable registration IDs and malformed tokens", () => {
    expect(isConfirmationToken("123")).toBe(false);
    expect(isConfirmationToken("A".repeat(64))).toBe(false);
    expect(isConfirmationToken("a".repeat(63))).toBe(false);
  });
});
