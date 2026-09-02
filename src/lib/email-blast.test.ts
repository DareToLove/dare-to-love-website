import { describe, expect, it } from "vitest";
import {
  audienceLabel,
  blastBodyHtml,
  blastFooterHtml,
  blastRecipients,
  normaliseAddress,
  unsubscribeLink,
  unsubscribeSignature,
  unsubscribeSignatureValid,
  validateBlast,
} from "./email-blast";

const SECRET = "test-secret";

describe("the unsubscribe link", () => {
  it("signs the address, so a link cannot be edited into somebody else's", () => {
    const mine = unsubscribeSignature("sam@example.com", SECRET);

    expect(unsubscribeSignatureValid("sam@example.com", mine, SECRET)).toBe(true);
    expect(unsubscribeSignatureValid("ali@example.com", mine, SECRET)).toBe(false);
  });

  it("ignores case and spacing, because email addresses do", () => {
    const signature = unsubscribeSignature("Sam@Example.com ", SECRET);

    expect(unsubscribeSignatureValid("sam@example.com", signature, SECRET)).toBe(true);
  });

  it("refuses a signature made with another secret", () => {
    const forged = unsubscribeSignature("sam@example.com", "other-secret");

    expect(unsubscribeSignatureValid("sam@example.com", forged, SECRET)).toBe(false);
  });

  it("refuses nonsense without throwing", () => {
    expect(unsubscribeSignatureValid("sam@example.com", "", SECRET)).toBe(false);
    expect(unsubscribeSignatureValid("sam@example.com", "zz", SECRET)).toBe(false);
  });

  it("refuses a right-length token that is not hex, rather than throwing", () => {
    // Buffer.from stops at the first non-hex pair, and timingSafeEqual throws
    // on the short buffer that comes back - which would 500 a public page.
    expect(unsubscribeSignatureValid("sam@example.com", "z".repeat(64), SECRET)).toBe(false);
    expect(unsubscribeSignatureValid("sam@example.com", "A".repeat(64), SECRET)).toBe(false);
  });

  it("builds a link that carries both halves", () => {
    const link = unsubscribeLink("https://example.com", "Sam@Example.com", SECRET);

    expect(link).toContain("https://example.com/unsubscribe?");
    expect(link).toContain("e=sam%40example.com");
    expect(link).toContain(`t=${unsubscribeSignature("sam@example.com", SECRET)}`);
  });
});

describe("blastRecipients", () => {
  const person = (email: string, first_name = "Sam") => ({ email, first_name });

  it("drops anybody who has opted out", () => {
    const list = blastRecipients([person("sam@example.com"), person("ali@example.com")], [
      "SAM@example.com",
    ]);

    expect(list.map((r) => r.email)).toEqual(["ali@example.com"]);
  });

  it("counts a member with four bookings once", () => {
    const list = blastRecipients(
      [person("sam@example.com"), person("Sam@Example.com"), person("sam@example.com")],
      []
    );

    expect(list).toHaveLength(1);
  });

  it("keeps the order it was given, so a half-finished send can be reasoned about", () => {
    const list = blastRecipients([person("b@example.com"), person("a@example.com")], []);

    expect(list.map((r) => r.email)).toEqual(["b@example.com", "a@example.com"]);
  });

  it("skips a row with no address rather than sending to nowhere", () => {
    expect(blastRecipients([person("")], [])).toEqual([]);
  });
});

describe("validateBlast", () => {
  it("passes a real message", () => {
    expect(
      validateBlast({ subject: "Money Balls in November", body: "Doors at seven. Bring a friend." })
    ).toEqual([]);
  });

  it("refuses an empty draft", () => {
    expect(validateBlast({ subject: "", body: "" })).toHaveLength(2);
  });

  it("refuses a subject line nobody will see the end of", () => {
    expect(validateBlast({ subject: "x".repeat(161), body: "x".repeat(30) })).toEqual([
      "Keep the subject under 160 characters.",
    ]);
  });
});

describe("what goes out with every blast", () => {
  it("names the sender, their address and the way out", () => {
    const footer = blastFooterHtml(
      { name: "DARE to LOVE Sports Club", address: "Mississauga, ON", email: "info@example.com" },
      "https://example.com/unsubscribe?e=sam%40example.com&t=abc"
    );

    expect(footer).toContain("DARE to LOVE Sports Club");
    expect(footer).toContain("Mississauga, ON");
    expect(footer).toContain("info@example.com");
    expect(footer).toContain("https://example.com/unsubscribe?e=sam%40example.com&amp;t=abc");
  });

  it("turns typed text into paragraphs and escapes anything that looks like markup", () => {
    const html = blastBodyHtml("Hello there\n\n<script>alert(1)</script>");

    expect(html).toContain("<p>Hello there</p>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("keeps a single newline as a line break", () => {
    expect(blastBodyHtml("One\nTwo")).toBe("<p>One<br>Two</p>");
  });
});

describe("audienceLabel", () => {
  it("says everyone when nothing is filtered", () => {
    expect(audienceLabel({})).toBe("Everyone who has registered");
  });

  it("spells out the segment being sent to", () => {
    expect(audienceLabel({ city: "Milton", region: "ON" })).toBe("Everyone in Milton, in ON");
  });
});

describe("normaliseAddress", () => {
  it("is the club's member key: lowercased and trimmed", () => {
    expect(normaliseAddress("  Sam@Example.COM ")).toBe("sam@example.com");
  });
});
