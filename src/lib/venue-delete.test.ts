import { describe, it, expect } from "vitest";
import { confirmsVenueDelete, venueDeletePhrase } from "./venue-delete";

const VENUE = "St. Marcellinus Secondary School";

describe("venueDeletePhrase", () => {
  it("is the word delete and the venue name", () => {
    expect(venueDeletePhrase(VENUE)).toBe(`delete ${VENUE}`);
  });

  it("collapses the spacing a name was stored with", () => {
    expect(venueDeletePhrase("  Cawthra   Park  ")).toBe("delete Cawthra Park");
  });
});

describe("confirmsVenueDelete", () => {
  it("accepts the phrase", () => {
    expect(confirmsVenueDelete(`delete ${VENUE}`, VENUE)).toBe(true);
  });

  it("accepts a different case and stray spacing", () => {
    expect(confirmsVenueDelete(`  DELETE   st. marcellinus secondary school `, VENUE)).toBe(true);
  });

  it("refuses the venue name on its own", () => {
    expect(confirmsVenueDelete(VENUE, VENUE)).toBe(false);
  });

  it("refuses the word delete on its own", () => {
    expect(confirmsVenueDelete("delete", VENUE)).toBe(false);
  });

  it("refuses another venue's phrase", () => {
    expect(confirmsVenueDelete("delete Cawthra Park", VENUE)).toBe(false);
  });

  it("refuses nothing typed", () => {
    expect(confirmsVenueDelete("", VENUE)).toBe(false);
  });

  it("refuses a venue with no name, so the phrase is never a bare delete", () => {
    expect(confirmsVenueDelete("delete", "  ")).toBe(false);
  });
});
