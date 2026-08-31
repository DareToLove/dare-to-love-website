import { describe, it, expect } from "vitest";
import {
  absoluteUrl,
  serializeJsonLd,
  breadcrumbSchema,
  clubSchema,
  faqSchema,
  pageMetadata,
  SITE_NAME,
  SITE_URL,
} from "./seo";
import { FAQS } from "./faq";

describe("absoluteUrl", () => {
  it("resolves a site-relative path against the site origin", () => {
    expect(absoluteUrl("/faq")).toBe(`${SITE_URL}/faq`);
  });
});

describe("clubSchema", () => {
  it("is a LocalBusiness subtype with the club's contact details", () => {
    const s = clubSchema();
    expect(s["@type"]).toBe("SportsClub");
    expect(s.email).toBe("daretolovesportsclub@yahoo.com");
    expect(s.telephone).toBe("+14167129992");
  });

  it("gives absolute URLs for the logo and card image", () => {
    const s = clubSchema();
    expect(String(s.logo)).toMatch(/^https?:\/\//);
    expect(String(s.image)).toMatch(/^https?:\/\//);
  });

  it("claims a locality but never invents a street address", () => {
    const address = clubSchema().address as Record<string, unknown>;
    expect(address.addressLocality).toBe("Mississauga");
    expect(address.streetAddress).toBeUndefined();
  });
});

describe("breadcrumbSchema", () => {
  it("numbers items from one and makes every URL absolute", () => {
    const s = breadcrumbSchema([
      { name: "Home", href: "/" },
      { name: "Pickleball", href: "/pickleball" },
    ]);
    const items = s.itemListElement as { position: number; item: string }[];
    expect(items.map((i) => i.position)).toEqual([1, 2]);
    expect(items.every((i) => i.item.startsWith("http"))).toBe(true);
  });
});

describe("faqSchema", () => {
  it("wraps every entry as a Question with an accepted answer", () => {
    const s = faqSchema(FAQS);
    const entries = s.mainEntity as { "@type": string; acceptedAnswer: { text: string } }[];
    expect(entries).toHaveLength(FAQS.length);
    expect(entries.every((e) => e["@type"] === "Question")).toBe(true);
    expect(entries[0].acceptedAnswer.text).toBe(FAQS[0].answer);
  });
});

describe("pageMetadata", () => {
  it("suffixes the club name once and sets a canonical", () => {
    const m = pageMetadata({ title: "Contact Us", description: "Reach the club.", path: "/contact" });
    expect(m.title).toBe(`Contact Us | ${SITE_NAME}`);
    expect(m.alternates.canonical).toBe("/contact");
  });

  it("declares the social card at the 1200x630 the crawlers expect", () => {
    const m = pageMetadata({
      title: "FAQ",
      description: "Answers.",
      path: "/faq",
      image: "/og/faq.jpg",
    });
    expect(m.openGraph.images[0]).toMatchObject({ url: "/og/faq.jpg", width: 1200, height: 630 });
    expect(m.twitter.images).toEqual(["/og/faq.jpg"]);
  });
});

describe("FAQS", () => {
  it("has no duplicate questions - a repeated Question invalidates the FAQPage", () => {
    const seen = new Set(FAQS.map((f) => f.question));
    expect(seen.size).toBe(FAQS.length);
  });

  it("answers every question with a full sentence", () => {
    for (const f of FAQS) {
      expect(f.answer.length).toBeGreaterThan(20);
      expect(f.question.endsWith("?")).toBe(true);
    }
  });
});

describe("serializeJsonLd", () => {
  const hostile = {
    "@type": "SportsClub",
    name: "</script><script>alert(1)</script>",
  } as const;

  it("leaves no literal </script> for the browser to act on", () => {
    const out = serializeJsonLd({ ...hostile });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<");
  });

  it("still parses back to exactly what went in", () => {
    const out = serializeJsonLd({ ...hostile });
    expect(JSON.parse(out)).toEqual({ ...hostile });
  });

  it("emits the escape sequence, not the character it stands for", () => {
    // The regression this guards: replacing "<" with a single-backslash
    // literal replaces it with itself, and every other assertion here still
    // passes on the JSON.parse round trip alone.
    const out = serializeJsonLd({ "@type": "Thing", name: "a < b" });
    expect(out).toContain(String.fromCharCode(92) + "u003c");
  });

  it("serialises a real graph unchanged apart from the escaping", () => {
    expect(JSON.parse(serializeJsonLd(clubSchema()))).toEqual(clubSchema());
  });
});
