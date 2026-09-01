import { describe, expect, it } from "vitest";
import {
  groupQuote,
  parseRoster,
  groupSavingTotalCents,
  MAX_GROUP_PEOPLE,
  REGULAR_SEASON_MAX_CENTS,
  rosterFrom,
  tierFor,
  validateGroupBooking,
  type GroupMemberInput,
} from "./group-booking";

const member = (first: string, last = "Player", email = ""): GroupMemberInput => ({
  firstName: first,
  lastName: last,
  email,
});

const roster = (count: number) =>
  Array.from({ length: count }, (_, index) => member(`Player${index + 1}`));

describe("tierFor", () => {
  it("matches the printed tiers", () => {
    // Lillian's figures of 2026-08-30. A change here is a price change.
    expect(tierFor(8)!.savingCents).toBe(2_500);
    expect(tierFor(16)!.savingCents).toBe(5_000);
    expect(tierFor(24)!.savingCents).toBe(7_500);
  });

  it("gives a group of seven nothing", () => {
    expect(tierFor(7)).toBeNull();
  });

  it("gives a group the best tier it reaches, not the first", () => {
    expect(tierFor(30)!.savingCents).toBe(7_500);
  });
});

describe("groupQuote", () => {
  it("takes the saving off the posted rate", () => {
    const quote = groupQuote(8);

    expect(quote.regularCents).toBe(REGULAR_SEASON_MAX_CENTS);
    expect(quote.perPersonCents).toBe(22_500);
    expect(quote.totalCents).toBe(180_000);
  });

  it("charges the posted rate to a group too small for a tier", () => {
    const quote = groupQuote(4);

    expect(quote.perPersonCents).toBe(REGULAR_SEASON_MAX_CENTS);
    expect(quote.tierLabel).toBeNull();
  });

  it("says how far off the next tier a group is", () => {
    expect(groupQuote(6).peopleToNextTier).toBe(2);
    expect(groupQuote(16).peopleToNextTier).toBe(8);
    expect(groupQuote(24).peopleToNextTier).toBeNull();
  });

  it("adds up what the whole group saves", () => {
    expect(groupSavingTotalCents(groupQuote(16))).toBe(80_000);
  });

  it("never prices a person below zero, whatever the posted rate is", () => {
    const quote = groupQuote(24, 5_000);

    expect(quote.perPersonCents).toBe(0);
    expect(quote.savingPerPersonCents).toBe(5_000);
  });

  it("treats nonsense as an empty group rather than throwing", () => {
    expect(groupQuote(Number.NaN).people).toBe(0);
    expect(groupQuote(-5).totalCents).toBe(0);
  });
});

describe("parseRoster", () => {
  it("reads one person per line", () => {
    expect(parseRoster("Sam Lee\nAli Khan")).toEqual([
      { firstName: "Sam", lastName: "Lee", email: "" },
      { firstName: "Ali", lastName: "Khan", email: "" },
    ]);
  });

  it("takes an email after a comma when the organiser has one", () => {
    expect(parseRoster("Sam Lee, sam@example.com")).toEqual([
      { firstName: "Sam", lastName: "Lee", email: "sam@example.com" },
    ]);
  });

  it("keeps a whole surname rather than splitting a name wrongly", () => {
    expect(parseRoster("Ana Maria Ruiz")[0]).toEqual({
      firstName: "Ana",
      lastName: "Maria Ruiz",
      email: "",
    });
  });

  it("ignores the blank lines a paste leaves behind", () => {
    expect(parseRoster("Sam Lee\n\n   \nAli Khan")).toHaveLength(2);
  });

  it("has nothing to say about an empty box", () => {
    expect(parseRoster("")).toEqual([]);
  });
});

describe("rosterFrom", () => {
  it("drops the blank rows a form leaves behind", () => {
    expect(rosterFrom([member("Sam"), member("", ""), member("Ali")])).toHaveLength(2);
  });

  it("trims names and lowercases emails", () => {
    expect(rosterFrom([{ firstName: " Sam ", lastName: " Lee ", email: " SAM@Example.COM " }])).toEqual([
      { firstName: "Sam", lastName: "Lee", email: "sam@example.com" },
    ]);
  });
});

describe("validateGroupBooking", () => {
  const good = {
    organiserFirstName: "Lillian",
    organiserLastName: "Mendoza",
    organiserEmail: "lillian@example.com",
    organiserPhone: "905 555 0100",
    sessionId: "12",
    members: roster(8),
  };

  it("passes a complete booking", () => {
    expect(validateGroupBooking(good)).toEqual([]);
  });

  it("needs a name on every person, not just a count", () => {
    expect(
      validateGroupBooking({ ...good, members: [...roster(7), member("Sam", "")] })
    ).toEqual(["Every person on the roster needs a first and last name."]);
  });

  it("refuses a group of one", () => {
    expect(validateGroupBooking({ ...good, members: roster(1) })).toEqual([
      "A group booking needs at least 2 people on the roster.",
    ]);
  });

  it("refuses a roster longer than one booking should carry", () => {
    expect(validateGroupBooking({ ...good, members: roster(MAX_GROUP_PEOPLE + 1) })).toEqual([
      `That is more than ${MAX_GROUP_PEOPLE} people. Split it into two bookings.`,
    ]);
  });

  it("lets a roster be names without email addresses", () => {
    expect(validateGroupBooking({ ...good, members: roster(8) })).toEqual([]);
  });

  it("still checks an email address that was typed", () => {
    expect(
      validateGroupBooking({ ...good, members: [...roster(7), member("Sam", "Lee", "nope")] })
    ).toEqual([
      "One of the roster email addresses does not look right. Leave it blank if you do not have it.",
    ]);
  });

  it("reports everything wrong with the organiser at once", () => {
    const problems = validateGroupBooking({
      organiserFirstName: "",
      organiserLastName: "",
      organiserEmail: "x",
      organiserPhone: "1",
      sessionId: "",
      members: roster(8),
    });

    expect(problems).toHaveLength(5);
  });
});
