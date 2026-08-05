import { describe, expect, it } from "vitest";
import { HEARD_ABOUT_OPTIONS, isHeardAbout } from "./intake";

describe("isHeardAbout", () => {
  it("accepts the listed options only", () => {
    expect(isHeardAbout(HEARD_ABOUT_OPTIONS[0])).toBe(true);
    expect(isHeardAbout("Other")).toBe(true);
    expect(isHeardAbout("<script>alert(1)</script>")).toBe(false);
    expect(isHeardAbout("")).toBe(false);
  });
});
