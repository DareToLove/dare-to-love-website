import { extraNightError, type ExtraNight } from "./venue-dates";
import { seasonDates } from "@/lib/venue-dates";

/** One venue as the admin "Add a venue" form describes it. */
export interface NewVenueInput {
  programSlug: string;
  name: string;
  address: string;
  city: string;
  entryNotes: string;
  courtNotes: string;
  /** 0=Sunday .. 6=Saturday */
  weekday: number;
  /** HH:MM */
  startTime: string;
  endTime: string;
  seasonStart: string;
  seasonEnd: string;
  capacity: number;
  skillLevel: string;
  /** Pre-tax season price in cents. */
  amountCents: number;
  priceKind: "season" | "session";
  /** Drop-in price in cents, or null for a block sold whole (Training Ground). */
  dropinCents: number | null;
  status: "open" | "full" | "training";
  /**
   * Nights outside the weekly pattern, typed in one at a time. Empty for the
   * ordinary venue, which is every Monday and nothing else.
   */
  extraNights: ExtraNight[];
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Everything checked before a single row is written. Kept out of the
 * transaction in `createVenue` so a mistyped form is a message rather than a
 * rollback, and pure so it can be tested without a database: the only thing it
 * cannot know is whether the program slug exists.
 */
export function validateNewVenue(
  input: NewVenueInput
): { ok: true } | { ok: false; error: string } {
  for (const night of input.extraNights) {
    const problem = extraNightError(night, input.seasonStart, input.seasonEnd);
    if (problem) return { ok: false, error: problem };
  }
  if (!input.name.trim()) return { ok: false, error: "The venue needs a name." };
  if (!input.address.trim()) return { ok: false, error: "The venue needs an address." };
  if (!input.city.trim()) return { ok: false, error: "The venue needs a city." };
  if (!HHMM.test(input.startTime) || !HHMM.test(input.endTime)) {
    return { ok: false, error: "Start and end time must both be set." };
  }
  if (input.endTime <= input.startTime) {
    return { ok: false, error: "The end time is not after the start time." };
  }
  if (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 500) {
    return { ok: false, error: "Capacity must be between 1 and 500." };
  }
  // Zero is allowed: the club runs free nights, and insertRegistration already
  // books a $0 package as paid rather than chasing an e-transfer for nothing.
  if (!Number.isInteger(input.amountCents) || input.amountCents < 0) {
    return { ok: false, error: "The season price is not a number." };
  }
  if (
    input.dropinCents !== null &&
    (!Number.isInteger(input.dropinCents) || input.dropinCents < 0)
  ) {
    return { ok: false, error: "The drop-in price is not a number." };
  }
  const { error } = seasonDates(input.weekday, input.seasonStart, input.seasonEnd);
  if (error) return { ok: false, error };
  return { ok: true };
}
