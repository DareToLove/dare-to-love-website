import { describe, expect, it } from "vitest";
import {
  NAMED_SPONSORS,
  partnerWebsiteHref,
  partnerWebsiteLabel,
  sponsorsWithLogos,
} from "./partners";

describe("partnerWebsiteHref", () => {
  it("keeps a normal address", () => {
    expect(partnerWebsiteHref("https://example.com/shop")).toBe("https://example.com/shop");
    expect(partnerWebsiteHref("http://example.com/")).toBe("http://example.com/");
  });

  it("assumes https for the bare domain most people type", () => {
    expect(partnerWebsiteHref("example.com")).toBe("https://example.com/");
    expect(partnerWebsiteHref("  www.example.com  ")).toBe("https://www.example.com/");
  });

  it("drops a scheme that would run code in a visitor's browser", () => {
    // Vendors type this field themselves and rows predate the portal's own
    // validation, so the page cannot assume the stored value is a web address.
    expect(partnerWebsiteHref("javascript:alert(1)")).toBeNull();
    expect(partnerWebsiteHref("data:text/html,<script>alert(1)</script>")).toBeNull();
  });

  it("drops nothing-there and unparseable values", () => {
    expect(partnerWebsiteHref(null)).toBeNull();
    expect(partnerWebsiteHref("")).toBeNull();
    expect(partnerWebsiteHref("   ")).toBeNull();
    expect(partnerWebsiteHref("call us")).toBeNull();
    expect(partnerWebsiteHref("localhost")).toBeNull();
  });
});

describe("partnerWebsiteLabel", () => {
  it("reads as the business's domain, without the www", () => {
    expect(partnerWebsiteLabel("https://www.example.com/shop?x=1")).toBe("example.com");
    expect(partnerWebsiteLabel("https://shop.example.co.uk/")).toBe("shop.example.co.uk");
  });
});

describe("sponsorsWithLogos", () => {
  it("shows nothing while the club still owes us the artwork", () => {
    // The page has to look finished on DB vendors alone, so a named sponsor
    // with no logo file is left out entirely rather than rendered as a
    // placeholder tile.
    expect(sponsorsWithLogos()).toEqual([]);
    expect(NAMED_SPONSORS.map((s) => s.name)).toEqual(["FCPC", "Domino's Pizza Empire"]);
  });

  it("shows a sponsor as soon as its own logo lands, without waiting for the others", () => {
    const shown = sponsorsWithLogos([
      { name: "FCPC", logo: "/images/partners/fcpc.svg", href: null },
      { name: "Domino's Pizza Empire", logo: null, href: null },
    ]);
    expect(shown.map((s) => s.name)).toEqual(["FCPC"]);
  });

  it("treats a blank path as no logo", () => {
    expect(sponsorsWithLogos([{ name: "FCPC", logo: "   ", href: null }])).toEqual([]);
  });
});
