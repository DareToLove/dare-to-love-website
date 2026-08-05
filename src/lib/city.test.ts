import { describe, it, expect } from "vitest";
import { searchCities, validateCity } from "./city";

describe("searchCities", () => {
  it("offers every province's copy of a repeated name, ahead of a loose match", () => {
    expect(searchCities("milton")).toEqual(["Milton, ON", "Milton, NS", "Hamilton, ON"]);
  });

  it("puts Ontario first", () => {
    expect(searchCities("cornwall")[0]).toBe("Cornwall, ON");
    expect(searchCities("stratford")[0]).toBe("Stratford, ON");
  });

  it("ranks a name that starts with the query above one that merely contains it", () => {
    const hits = searchCities("port");
    expect(hits[0].startsWith("Port ")).toBe(true);
  });

  it("matches on any word, not just the first", () => {
    expect(searchCities("catharines")).toContain("St. Catharines, ON");
  });

  it("ignores accents, case, and punctuation", () => {
    expect(searchCities("montreal")).toContain("Montréal, QC");
    expect(searchCities("MISSISSAUGA")).toContain("Mississauga, ON");
    expect(searchCities("st. marys")).toContain("St. Marys, ON");
  });

  it("respects the limit and says nothing about an empty box", () => {
    expect(searchCities("a", 3)).toHaveLength(3);
    expect(searchCities("")).toEqual([]);
    expect(searchCities("   ")).toEqual([]);
  });

  it("returns nothing for a place we do not list", () => {
    expect(searchCities("zzzznowhere")).toEqual([]);
  });
});

describe("validateCity", () => {
  it("accepts blank, a listed city, and a hamlet we never heard of", () => {
    expect(validateCity("")).toBeNull();
    expect(validateCity(null)).toBeNull();
    expect(validateCity("Milton, ON")).toBeNull();
    expect(validateCity("Belfountain")).toBeNull();
  });

  it("rejects an essay", () => {
    expect(validateCity("x".repeat(81))).toBe("That city name is too long.");
  });
});
