import { describe, expect, it } from "vitest";
import {
  blankSeats,
  buildNightList,
  dropInInstruction,
  nameOnList,
  nightListHeading,
  nightListIsOpen,
  type NightBooking,
} from "./night-list";

let seq = 0;
const booking = (over: Partial<NightBooking> = {}): NightBooking => {
  seq += 1;
  return {
    registration_id: String(seq),
    first_name: "Player",
    last_name: String(seq),
    kind: "season",
    rsvp: null,
    status: "paid",
    created_at: `2026-09-01T10:${String(seq).padStart(2, "0")}:00Z`,
    ...over,
  };
};

describe("nightListIsOpen", () => {
  it("opens seven days before the night, like the WhatsApp message", () => {
    expect(nightListIsOpen("2026-09-21", "2026-09-14")).toBe(true);
    expect(nightListIsOpen("2026-09-21", "2026-09-15")).toBe(true);
  });

  it("is not open eight days out", () => {
    expect(nightListIsOpen("2026-09-21", "2026-09-13")).toBe(false);
  });

  it("is open on the night itself and closed the day after", () => {
    expect(nightListIsOpen("2026-09-21", "2026-09-21")).toBe(true);
    expect(nightListIsOpen("2026-09-21", "2026-09-22")).toBe(false);
  });

  it("counts calendar days across a month boundary", () => {
    expect(nightListIsOpen("2026-10-02", "2026-09-25")).toBe(true);
    expect(nightListIsOpen("2026-10-02", "2026-09-24")).toBe(false);
  });
});

describe("nameOnList", () => {
  it("keeps the bundler's name and puts the sub in brackets", () => {
    expect(nameOnList(booking({ first_name: "Kristine", last_name: "L", sub_name: "Marco" }))).toBe(
      "Kristine L (sub Marco)"
    );
  });

  it("is just the name when nobody is subbing", () => {
    expect(nameOnList(booking({ first_name: "Lillian", last_name: "M" }))).toBe("Lillian M");
  });

  it("ignores a blank sub rather than printing an empty bracket", () => {
    expect(nameOnList(booking({ first_name: "Joe", last_name: "B", sub_name: "  " }))).toBe("Joe B");
  });
});

describe("buildNightList", () => {
  it("numbers bundlers first and continues the same run through drop-ins", () => {
    const list = buildNightList(
      [
        booking({ first_name: "Joe", last_name: "A" }),
        booking({ first_name: "Jane", last_name: "B" }),
        booking({ first_name: "Luigi", last_name: "C", kind: "dropin" }),
      ],
      20
    );

    expect(list.bundlers.map((s) => [s.number, s.label])).toEqual([
      [1, "Joe A"],
      [2, "Jane B"],
    ]);
    expect(list.dropIns.map((s) => [s.number, s.label])).toEqual([[3, "Luigi C"]]);
  });

  it("leaves a blank number when a bundler pulls out with no sub", () => {
    const list = buildNightList(
      [
        booking({ first_name: "Joe", last_name: "A" }),
        booking({ first_name: "Gone", last_name: "Away", rsvp: "out" }),
      ],
      20
    );

    expect(list.bundlers[1]).toEqual({
      number: 2,
      label: "",
      empty: true,
      paid: false,
      registration_id: null,
    });
    expect(blankSeats(list)).toBe(1);
  });

  it("keeps the seat filled when the bundler found their own sub", () => {
    const list = buildNightList(
      [booking({ first_name: "Kristine", last_name: "L", rsvp: "out", sub_name: "Marco" })],
      20
    );

    expect(list.bundlers[0].label).toBe("Kristine L (sub Marco)");
    expect(list.bundlers[0].empty).toBe(false);
    expect(blankSeats(list)).toBe(0);
  });

  it("does not hand a bundler's blank seat to the next drop-in", () => {
    // The whole point of the blank: the club would rather the bundler found a
    // sub than have the list quietly fill itself.
    const list = buildNightList(
      [
        booking({ first_name: "Out", last_name: "Bundler", rsvp: "out" }),
        booking({ first_name: "Second", last_name: "Bundler" }),
        booking({ first_name: "Drop", last_name: "In", kind: "dropin" }),
      ],
      2
    );

    expect(list.bundlers).toHaveLength(2);
    expect(list.dropIns).toHaveLength(0);
    expect(list.waiting.map((s) => s.label)).toEqual(["Drop In"]);
  });

  it("puts drop-ins past the cap on a waiting list numbered from 1", () => {
    const list = buildNightList(
      [
        booking({ first_name: "In", last_name: "One", kind: "dropin" }),
        booking({ first_name: "In", last_name: "Two", kind: "dropin" }),
        booking({ first_name: "Wait", last_name: "One", kind: "dropin" }),
        booking({ first_name: "Wait", last_name: "Two", kind: "dropin" }),
      ],
      2
    );

    expect(list.dropIns.map((s) => s.number)).toEqual([1, 2]);
    expect(list.waiting.map((s) => [s.number, s.label])).toEqual([
      [1, "Wait One"],
      [2, "Wait Two"],
    ]);
  });

  it("drops a drop-in who pulled out instead of holding a blank for them", () => {
    // A drop-in who cancels held nothing back from anybody, so there is no gap
    // to leave - unlike a bundler's seat, which was theirs for the season.
    const list = buildNightList(
      [
        booking({ first_name: "Stays", last_name: "In", kind: "dropin" }),
        booking({ first_name: "Pulled", last_name: "Out", kind: "dropin", rsvp: "out" }),
      ],
      20
    );

    expect(list.dropIns.map((s) => s.label)).toEqual(["Stays In"]);
  });

  it("orders each block by when the booking was taken", () => {
    const list = buildNightList(
      [
        booking({ first_name: "Later", last_name: "One", created_at: "2026-09-02T09:00:00Z" }),
        booking({ first_name: "Earlier", last_name: "One", created_at: "2026-09-01T09:00:00Z" }),
      ],
      20
    );

    expect(list.bundlers.map((s) => s.label)).toEqual(["Earlier One", "Later One"]);
  });

  it("marks who has paid, which is what the handwritten list tracks", () => {
    const list = buildNightList(
      [
        booking({ first_name: "Paid", last_name: "One", kind: "dropin", status: "paid" }),
        booking({ first_name: "Owing", last_name: "One", kind: "dropin", status: "pending_payment" }),
      ],
      20
    );

    expect(list.dropIns.map((s) => s.paid)).toEqual([true, false]);
  });

  it("treats a session package as a bundler, not a drop-in", () => {
    const list = buildNightList([booking({ kind: "session", first_name: "Sess", last_name: "P" })], 20);

    expect(list.bundlers.map((s) => s.label)).toEqual(["Sess P"]);
    expect(list.dropIns).toHaveLength(0);
  });

  it("survives a night nobody has booked", () => {
    const list = buildNightList([], 20);

    expect(list).toEqual({ bundlers: [], dropIns: [], waiting: [], capacity: 20 });
  });
});

describe("nightListHeading", () => {
  it("reads the way the club has always written it", () => {
    expect(
      nightListHeading({
        location: "SFX",
        dayAndDate: "Mon., Sept. 21",
        time: "6:15-8:00",
        capacity: 20,
      })
    ).toBe("Who's playing at SFX Mon., Sept. 21; 6:15-8:00 (max. 20 players)");
  });

  it("leaves the time out rather than printing an empty gap", () => {
    expect(
      nightListHeading({ location: "SFX", dayAndDate: "Mon., Sept. 21", time: null, capacity: 20 })
    ).toBe("Who's playing at SFX Mon., Sept. 21 (max. 20 players)");
  });
});

describe("dropInInstruction", () => {
  it("quotes the with-tax amount and both ways to pay", () => {
    expect(
      dropInInstruction({
        priceCents: 1000,
        site: "daretolovesports.ca",
        etransferTo: "daretolovesportsclub@yahoo.com",
      })
    ).toBe(
      "please register at daretolovesports.ca, and send $11.30 ($10+tax) to daretolovesportsclub@yahoo.com or pay by credit card online"
    );
  });

  it("falls back to words when the court has no drop-in price", () => {
    expect(dropInInstruction({ priceCents: null, site: "x.ca", etransferTo: "a@b.c" })).toContain(
      "send the drop-in fee to a@b.c"
    );
  });
});
