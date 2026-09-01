import { describe, expect, it } from "vitest";
import {
  eventPriceLabel,
  eventState,
  eventStateLabel,
  eventTimeLabel,
  pastEvents,
  slugifyEventTitle,
  upcomingEvents,
  validateEvent,
  type ClubEvent,
} from "./club-events";

const event = (over: Partial<ClubEvent> & { id: string; event_date: string }): ClubEvent => ({
  slug: `event-${over.id}`,
  title: `Event ${over.id}`,
  summary: "",
  description: null,
  start_time: null,
  end_time: null,
  location_name: "",
  address: "",
  price_cents: 0,
  signup_url: "",
  published: true,
  cancelled_at: null,
  ...over,
});

describe("eventState", () => {
  it("separates tonight from what is still coming", () => {
    expect(eventState({ event_date: "2026-09-01", cancelled_at: null }, "2026-09-01")).toBe("today");
    expect(eventState({ event_date: "2026-09-02", cancelled_at: null }, "2026-09-01")).toBe("upcoming");
    expect(eventState({ event_date: "2026-08-31", cancelled_at: null }, "2026-09-01")).toBe("past");
  });

  it("says cancelled whatever the date", () => {
    expect(eventState({ event_date: "2026-12-31", cancelled_at: "2026-09-01" }, "2026-09-01")).toBe("cancelled");
    expect(eventStateLabel("cancelled")).toBe("Cancelled");
  });
});

describe("upcomingEvents", () => {
  it("lists soonest first", () => {
    const list = upcomingEvents(
      [event({ id: "b", event_date: "2026-12-31" }), event({ id: "a", event_date: "2026-10-01" })],
      "2026-09-01"
    );

    expect(list.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("keeps a cancelled event on the page until its date passes", () => {
    // Somebody with the date in their calendar has to find out it is off.
    const list = upcomingEvents([event({ id: "a", event_date: "2026-10-01", cancelled_at: "2026-09-01" })], "2026-09-01");

    expect(list).toHaveLength(1);
  });

  it("leaves out drafts", () => {
    expect(upcomingEvents([event({ id: "a", event_date: "2026-10-01", published: false })], "2026-09-01")).toEqual([]);
  });

  it("keeps today's event on the upcoming list, not the archive", () => {
    const today = event({ id: "a", event_date: "2026-09-01" });

    expect(upcomingEvents([today], "2026-09-01")).toHaveLength(1);
    expect(pastEvents([today], "2026-09-01")).toHaveLength(0);
  });

  it("puts the archive newest first", () => {
    const list = pastEvents(
      [event({ id: "old", event_date: "2025-01-01" }), event({ id: "recent", event_date: "2026-08-01" })],
      "2026-09-01"
    );

    expect(list.map((e) => e.id)).toEqual(["recent", "old"]);
  });
});

describe("labels", () => {
  it("writes a free event as free, not as $0.00", () => {
    expect(eventPriceLabel(0)).toBe("Free");
    expect(eventPriceLabel(1130)).toBe("$11.30");
  });

  it("shows a time range only when there is a start", () => {
    expect(eventTimeLabel("19:00:00", "22:00:00")).toBe("19:00 - 22:00");
    expect(eventTimeLabel("19:00:00", null)).toBe("19:00");
    expect(eventTimeLabel(null, "22:00:00")).toBe("");
  });
});

describe("slugifyEventTitle", () => {
  it("makes a URL out of a title", () => {
    expect(slugifyEventTitle("Glow in the Dark New Year's Eve")).toBe("glow-in-the-dark-new-year-s-eve");
  });

  it("is empty when there is nothing to slug", () => {
    expect(slugifyEventTitle("!!!")).toBe("");
  });
});

describe("validateEvent", () => {
  const good = { title: "Money Balls", eventDate: "2026-11-14", summary: "", priceCents: 0, signupUrl: "" };

  it("passes a complete event", () => {
    expect(validateEvent(good, "2026-09-01")).toEqual([]);
  });

  it("reports everything wrong at once", () => {
    const problems = validateEvent(
      { title: "", eventDate: "nope", summary: "x".repeat(301), priceCents: -1, signupUrl: "www.example.com" },
      "2026-09-01"
    );

    expect(problems).toHaveLength(5);
  });

  it("warns about a past date rather than refusing it", () => {
    expect(validateEvent({ ...good, eventDate: "2026-01-01" }, "2026-09-01")).toEqual([
      "That date has already passed. Save it only if you are recording a past event.",
    ]);
  });

  it("accepts a sign-up link on another site", () => {
    expect(validateEvent({ ...good, signupUrl: "https://example.com/tickets" }, "2026-09-01")).toEqual([]);
  });
});
