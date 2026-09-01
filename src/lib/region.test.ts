import { describe, expect, it } from "vitest";
import {
  cityWithoutRegion,
  DEFAULT_COUNTRY,
  normaliseCountry,
  normaliseRegion,
  placeFor,
  regionFromCityLabel,
  regionLabel,
} from "./region";

describe("regionFromCityLabel", () => {
  it("reads the province off a picked suggestion", () => {
    expect(regionFromCityLabel("Milton, ON")).toBe("ON");
    expect(regionFromCityLabel("Halifax, NS")).toBe("NS");
  });

  it("says nothing about a city somebody typed by hand", () => {
    // Better than guessing: there are two Miltons, and filing a Nova Scotian
    // under Peel is worse than an empty column.
    expect(regionFromCityLabel("Milton")).toBe("");
  });

  it("ignores a suffix that is not a province", () => {
    expect(regionFromCityLabel("Paris, FR")).toBe("");
  });
});

describe("cityWithoutRegion", () => {
  it("drops the province from a line that already names it", () => {
    expect(cityWithoutRegion("Milton, ON")).toBe("Milton");
  });

  it("leaves a plain city alone", () => {
    expect(cityWithoutRegion("Bolton")).toBe("Bolton");
  });
});

describe("regionLabel", () => {
  it("writes a code out in full", () => {
    expect(regionLabel("ON")).toBe("Ontario");
  });

  it("passes an unknown region through rather than blanking it", () => {
    expect(regionLabel("New York")).toBe("New York");
  });
});

describe("normalising what the form sent", () => {
  it("upper-cases a two-letter code so ON and on are one segment", () => {
    expect(normaliseRegion("on")).toBe("ON");
  });

  it("keeps a longer region as typed", () => {
    expect(normaliseRegion(" New York ")).toBe("New York");
  });

  it("defaults a blank country rather than storing nothing", () => {
    expect(normaliseCountry("")).toBe(DEFAULT_COUNTRY);
  });

  it("matches a known country however it was capitalised", () => {
    expect(normaliseCountry("canada")).toBe("Canada");
    expect(normaliseCountry("united states")).toBe("United States");
  });

  it("takes a country nobody listed", () => {
    expect(normaliseCountry("Mexico")).toBe("Mexico");
  });
});

describe("placeFor", () => {
  it("falls back to the province the city implies", () => {
    expect(placeFor({ city: "Milton, ON", region: "", country: "" })).toEqual({
      region: "ON",
      country: "Canada",
    });
  });

  it("keeps what the player chose over what the city implies", () => {
    expect(placeFor({ city: "Milton, ON", region: "NS", country: "Canada" }).region).toBe("NS");
  });

  it("leaves the region empty when nothing answers it", () => {
    expect(placeFor({ city: "Bolton", region: "", country: "Canada" }).region).toBe("");
  });
});
