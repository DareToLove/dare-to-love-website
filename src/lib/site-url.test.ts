import { describe, expect, it } from "vitest";
import { publicSiteOrigin } from "./site-url";

describe("publicSiteOrigin", () => {
  it("uses localhost during local development", () => {
    expect(publicSiteOrigin("http://localhost:3000", "development")).toBe(
      "http://localhost:3000"
    );
  });

  it("never puts a localhost example value into production email", () => {
    expect(publicSiteOrigin("http://localhost:3000", "production")).toBe(
      "https://daretolovesports.ca"
    );
  });

  it("keeps a configured production HTTPS origin and drops its path", () => {
    expect(publicSiteOrigin("https://www.daretolovesports.ca/old/path", "production")).toBe(
      "https://www.daretolovesports.ca"
    );
  });

  it("falls back safely for malformed and non-web URLs", () => {
    expect(publicSiteOrigin("not a url", "production")).toBe("https://daretolovesports.ca");
    expect(publicSiteOrigin("ftp://daretolovesports.ca", "production")).toBe(
      "https://daretolovesports.ca"
    );
  });
});
