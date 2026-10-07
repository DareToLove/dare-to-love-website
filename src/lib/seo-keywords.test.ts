import { describe, it, expect } from "vitest";
import { CORE_KEYWORDS, PAGE_KEYWORDS, SEARCH_PLACES, keywordsFor } from "./seo-keywords";
import { pageMetadata } from "./seo";

describe("keywordsFor", () => {
  it("puts the page's own phrases ahead of the club-wide ones", () => {
    const k = keywordsFor("/pickleball");
    expect(k[0]).toBe(PAGE_KEYWORDS["/pickleball"][0]);
    expect(k).toEqual(expect.arrayContaining([...CORE_KEYWORDS]));
  });

  it("falls back to the core set for a page with no entry", () => {
    expect(keywordsFor("/policies")).toEqual([...CORE_KEYWORDS]);
  });

  it("drops case-insensitive duplicates and keeps caller extras first", () => {
    const k = keywordsFor("/pickleball", ["Pickleball", "glow pickleball"]);
    expect(k[0]).toBe("Pickleball");
    expect(k[1]).toBe("glow pickleball");
    expect(k.filter((p) => p.toLowerCase() === "pickleball")).toHaveLength(1);
  });
});

describe("PAGE_KEYWORDS", () => {
  // A phrase naming a city the club does not play in pulls searchers who
  // bounce straight back - see the header of seo-keywords.ts.
  const elsewhere = /\b(toronto|oakville|milton|burlington|vaughan|hamilton|etobicoke)\b/i;

  it("names no city the club does not play in", () => {
    const all = [...CORE_KEYWORDS, ...Object.values(PAGE_KEYWORDS).flat()];
    expect(all.filter((p) => elsewhere.test(p))).toEqual([]);
  });

  it("covers every place the club plays on the pickleball page", () => {
    for (const place of SEARCH_PLACES) {
      expect(PAGE_KEYWORDS["/pickleball"]).toContain(`pickleball ${place}`);
    }
  });
});

describe("pageMetadata keywords", () => {
  it("carries the page's keywords into the metadata", () => {
    const m = pageMetadata({ title: "Lessons", description: "x", path: "/lessons" });
    expect(m.keywords).toContain("pickleball lessons Mississauga");
  });
});
