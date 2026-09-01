import { describe, expect, it } from "vitest";
import {
  attendanceLabel,
  expectedLabel,
  summariseNight,
  unpaidLabel,
  type NightEntryLike,
} from "./night-summary";

function entry(overrides: Partial<NightEntryLike> = {}): NightEntryLike {
  return { rsvp: null, present: null, status: "paid", ...overrides };
}

describe("summariseNight", () => {
  it("counts an empty night without inventing anybody", () => {
    expect(summariseNight([])).toEqual({
      booked: 0,
      said_in: 0,
      said_out: 0,
      no_answer: 0,
      marked_present: 0,
      marked_absent: 0,
      not_marked: 0,
      subbed: 0,
      unpaid: 0,
    });
  });

  it("keeps yes, no and silence apart", () => {
    const summary = summariseNight([
      entry({ rsvp: "in" }),
      entry({ rsvp: "in" }),
      entry({ rsvp: "out" }),
      entry(),
    ]);

    expect(summary.said_in).toBe(2);
    expect(summary.said_out).toBe(1);
    expect(summary.no_answer).toBe(1);
    expect(summary.booked).toBe(4);
  });

  it("keeps marked-absent apart from never-marked", () => {
    const summary = summariseNight([
      entry({ present: true }),
      entry({ present: false }),
      entry(),
    ]);

    expect(summary.marked_present).toBe(1);
    expect(summary.marked_absent).toBe(1);
    expect(summary.not_marked).toBe(1);
  });

  it("counts who still owes money", () => {
    const summary = summariseNight([
      entry({ status: "pending_payment" }),
      entry({ status: "paid" }),
    ]);

    expect(summary.unpaid).toBe(1);
  });
});

describe("expectedLabel", () => {
  it("says so plainly when nobody is booked", () => {
    expect(expectedLabel(summariseNight([]))).toBe("Nobody booked for this night");
  });

  it("leads with who is coming and names what is still unknown", () => {
    const summary = summariseNight([
      entry({ rsvp: "in" }),
      entry({ rsvp: "out" }),
      entry(),
      entry(),
    ]);

    expect(expectedLabel(summary)).toBe("1 coming, 1 out, 2 not answered");
  });

  it("drops the parts that are zero", () => {
    expect(expectedLabel(summariseNight([entry({ rsvp: "in" })]))).toBe("1 coming");
  });
});

describe("attendanceLabel", () => {
  it("says nothing at all until somebody has been marked", () => {
    // "0 turned up" and "nobody has ticked anyone yet" look the same on screen
    // and mean opposite things, so before the first tick there is no line.
    expect(attendanceLabel(summariseNight([entry(), entry()]))).toBeNull();
    expect(attendanceLabel(summariseNight([]))).toBeNull();
  });

  it("reports the marks once they exist, including who is still unmarked", () => {
    const summary = summariseNight([
      entry({ present: true }),
      entry({ present: false }),
      entry(),
    ]);

    expect(attendanceLabel(summary)).toBe("1 turned up, 1 did not, 1 not marked");
  });
});

describe("unpaidLabel", () => {
  it("is silent when the money is all in", () => {
    expect(unpaidLabel(summariseNight([entry()]))).toBeNull();
  });

  it("counts one and many correctly", () => {
    expect(unpaidLabel(summariseNight([entry({ status: "pending_payment" })]))).toBe(
      "1 still to pay"
    );
    expect(
      unpaidLabel(
        summariseNight([entry({ status: "pending_payment" }), entry({ status: "pending_payment" })])
      )
    ).toBe("2 still to pay");
  });
});

describe("subbed seats", () => {
  const seat = entry;

  it("counts a seat with a sub as somebody coming, not somebody out", () => {
    // Appointing a sub sets the bundler's RSVP to "out". Reading that as an
    // empty spot would have an organiser set out one court too few for a night
    // that is actually full.
    const summary = summariseNight([seat({ rsvp: "out", sub_name: "Marco" })]);

    expect(summary.said_in).toBe(1);
    expect(summary.said_out).toBe(0);
    expect(summary.subbed).toBe(1);
  });

  it("does not double count - the subbed seat is inside said_in", () => {
    const summary = summariseNight([
      seat({ rsvp: "in" }),
      seat({ rsvp: "out", sub_name: "Marco" }),
      seat({ rsvp: "out" }),
    ]);

    expect(summary.booked).toBe(3);
    expect(summary.said_in).toBe(2);
    expect(summary.said_out).toBe(1);
  });

  it("says how many are on a sub, so the number can be checked", () => {
    expect(expectedLabel(summariseNight([seat({ rsvp: "out", sub_name: "Marco" })]))).toBe(
      "1 coming (1 on a sub)"
    );
  });

  it("leaves the line alone when nobody is subbing", () => {
    expect(expectedLabel(summariseNight([seat({ rsvp: "in" })]))).toBe("1 coming");
  });
});
