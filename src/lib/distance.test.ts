import { describe, it, expect } from "vitest";
import { distanceKm } from "./distance";

describe("distanceKm", () => {
  it("zero for identical points", () => {
    expect(distanceKm(43.5, -79.6, 43.5, -79.6)).toBe(0);
  });
  it("Toronto to Mississauga roughly 20-30 km", () => {
    const d = distanceKm(43.6532, -79.3832, 43.589, -79.6441);
    expect(d).toBeGreaterThan(15);
    expect(d).toBeLessThan(35);
  });
});
