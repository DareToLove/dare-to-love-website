import { describe, it, expect } from "vitest";
import { spotsLeft } from "./capacity";

describe("spotsLeft", () => {
  it("subtracts season and dropin counts from capacity", () => {
    expect(spotsLeft({ capacity: 30, seasonLikeCount: 20, dropinCountForDate: 5 })).toBe(5);
  });
  it("never goes below zero", () => {
    expect(spotsLeft({ capacity: 10, seasonLikeCount: 12, dropinCountForDate: 3 })).toBe(0);
  });
  it("full at exactly capacity", () => {
    expect(spotsLeft({ capacity: 10, seasonLikeCount: 10, dropinCountForDate: 0 })).toBe(0);
  });
});
