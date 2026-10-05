import { formatCents } from "./money";
/**
 * The club's own events: Glow in the Dark, Cardiac Crash, Money Balls, Dink
 * & Dash - and whatever Lillian adds next.
 *
 * These are not session nights. A session is a weekly booking with a roster, a
 * capacity and a price list; an event is one date with a name, sometimes free
 * and sometimes ticketed somewhere else entirely. What they have in common is
 * that a player wants to know two things: when is it, and can I still come.
 *
 * PKLball+ reads the same rows for the club's page there, so everything a
 * reader needs has to be on the row rather than worked out by whichever site
 * happens to be rendering it.
 */

export interface ClubEvent {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string | null;
  /** YYYY-MM-DD, Toronto. */
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  location_name: string;
  address: string;
  price_cents: number;
  signup_url: string;
  published: boolean;
  cancelled_at: string | null;
}

export type EventState = "upcoming" | "today" | "past" | "cancelled";

/** Where an event stands, relative to a Toronto date. */
export function eventState(event: Pick<ClubEvent, "event_date" | "cancelled_at">, today: string): EventState {
  if (event.cancelled_at) return "cancelled";
  if (event.event_date === today) return "today";
  return event.event_date > today ? "upcoming" : "past";
}

/** What a player sees where the date would say something more than a date. */
export function eventStateLabel(state: EventState): string {
  switch (state) {
    case "cancelled":
      return "Cancelled";
    case "today":
      return "Tonight";
    case "past":
      return "Already happened";
    default:
      return "Coming up";
  }
}

/**
 * The events a player should see, soonest first.
 *
 * Cancelled events stay in the list until their date passes rather than
 * disappearing. Somebody who has the date in their calendar needs to find out
 * it is off, and an event that has quietly vanished from a page reads as a
 * website problem, not as a cancellation.
 */
export function upcomingEvents(events: readonly ClubEvent[], today: string): ClubEvent[] {
  return events
    .filter((event) => event.published && event.event_date >= today)
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || a.title.localeCompare(b.title));
}

/** The ones that have already run, newest first, for the archive below. */
export function pastEvents(events: readonly ClubEvent[], today: string): ClubEvent[] {
  return events
    .filter((event) => event.published && event.event_date < today)
    .sort((a, b) => b.event_date.localeCompare(a.event_date));
}

/** "Free", or the price, the way every other price on this site is written. */
export function eventPriceLabel(priceCents: number): string {
  if (!Number.isFinite(priceCents) || priceCents <= 0) return "Free";
  return formatCents(priceCents);
}

/**
 * The time range, when there is one.
 *
 * Times arrive from MySQL as HH:MM:SS and are shown as the club writes them.
 * An event with no times is common - "New Year's Eve" needs no start time to
 * be worth putting on the page - so this returns an empty string rather than
 * inventing midnight.
 */
export function eventTimeLabel(start: string | null, end: string | null): string {
  const trim = (value: string | null) => (value ? value.slice(0, 5) : "");
  const from = trim(start);
  const to = trim(end);
  if (!from) return "";
  return to ? `${from} - ${to}` : from;
}

/** URL-safe slug from a title, so staff never have to type one. */
export function slugifyEventTitle(title: string): string {
  return String(title ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export interface EventInput {
  title: string;
  eventDate: string;
  summary: string;
  priceCents: number;
  signupUrl: string;
}

/** Everything wrong with a submitted event, so staff fix it in one pass. */
export function validateEvent(input: EventInput, today: string): string[] {
  const problems: string[] = [];
  if (!input.title.trim()) problems.push("Give the event a name.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) {
    problems.push("Pick a date for the event.");
  } else if (input.eventDate < today) {
    // Warned about, not blocked: staff do add an event after it has run, to
    // fill in the archive. This is caught at the form so it is never a surprise.
    problems.push("That date has already passed. Save it only if you are recording a past event.");
  }
  if (input.summary.length > 300) problems.push("Keep the one-line summary under 300 characters.");
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0) {
    problems.push("The price has to be a whole number of cents, or zero for a free event.");
  }
  if (input.signupUrl && !/^https?:\/\//i.test(input.signupUrl)) {
    problems.push("A sign-up link has to start with http:// or https://.");
  }
  // Only worth saying when there *is* a name: a blank title is already
  // reported above, and two messages about one empty box reads as a bug.
  if (input.title.trim() && !slugifyEventTitle(input.title)) {
    problems.push("The name needs at least one letter or number in it.");
  }
  return problems;
}
