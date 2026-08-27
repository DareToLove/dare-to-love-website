import { describe, expect, it } from "vitest";
import { playerPasswordError } from "./player-password";

describe("playerPasswordError", () => {
  it("requires at least eight characters", () => {
    expect(playerPasswordError("short", "short")).toBe("short");
  });

  it("requires the confirmation to match", () => {
    expect(playerPasswordError("long-enough", "different")).toBe("mismatch");
  });

  it("accepts a matching password", () => {
    expect(playerPasswordError("long-enough", "long-enough")).toBeNull();
  });
});
