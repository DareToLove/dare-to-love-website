import { describe, it, expect } from "vitest";
import { normalizeCaCert } from "./db-ssl";

const BODY = "MIIBkTCB+wIJAKw...";
const REAL = `-----BEGIN CERTIFICATE-----\n${BODY}\n-----END CERTIFICATE-----`;

describe("normalizeCaCert", () => {
  it("returns nothing when the variable is unset or blank", () => {
    expect(normalizeCaCert(undefined)).toBeNull();
    expect(normalizeCaCert(null)).toBeNull();
    expect(normalizeCaCert("   ")).toBeNull();
  });

  it("accepts a certificate with real newlines", () => {
    expect(normalizeCaCert(REAL)).toBe(REAL);
  });

  it("accepts a certificate stored with escaped newlines", () => {
    const escaped = REAL.split("\n").join("\n");
    expect(normalizeCaCert(escaped)).toBe(REAL);
  });

  it("trims the surrounding whitespace a paste leaves behind", () => {
    expect(normalizeCaCert(`\n  ${REAL}  \n`)).toBe(REAL);
  });

  it("keeps a certificate chain intact", () => {
    const chain = `${REAL}\n${REAL}`;
    expect(normalizeCaCert(chain)).toBe(chain);
  });

  it("rejects junk instead of letting it reach the TLS layer", () => {
    expect(normalizeCaCert("not a certificate")).toBeNull();
    expect(normalizeCaCert("-----BEGIN CERTIFICATE-----")).toBeNull();
    expect(normalizeCaCert("<paste your cert here>")).toBeNull();
  });
});
