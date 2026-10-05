import "server-only";
import { q, one } from "@/lib/db/mysql";
import { nightsCovered, type PaddleChoice } from "@/lib/paddle";

/** The paddle question is a pickleball question. */
export async function isPickleballSession(sessionId: string): Promise<boolean> {
  const row = await one<{ slug: string }>(
    `SELECT p.slug FROM dtl_sessions s JOIN dtl_programs p ON p.id = s.programId WHERE s.id = ?`,
    [sessionId]
  );
  return row?.slug === "pickleball";
}

/**
 * Nights a rental would cover, counted from the database rather than trusted
 * from the form - the same count the registration page quotes.
 */
export async function rentalNightsFor(
  sessionId: string,
  priceOption: { kind: string; window_start: string | null; window_end: string | null },
  selectedDateIds: readonly string[],
  today: string
): Promise<number> {
  if (priceOption.kind === "dropin") return selectedDateIds.length;
  const nights = await q<{ id: string; play_date: string; status: string }>(
    `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
       FROM dtl_session_dates WHERE sessionId = ? AND playDate >= ?`,
    [sessionId, today]
  );
  return nightsCovered(priceOption, nights, selectedDateIds);
}

/** Rental nights for every non-drop-in package on a page, keyed by price id. */
export async function rentalNightsByPrice(
  sessionId: string,
  prices: readonly { id: string; kind: string; window_start: string | null; window_end: string | null }[],
  today: string
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const p of prices) {
    if (p.kind !== "dropin") out[p.id] = await rentalNightsFor(sessionId, p, [], today);
  }
  return out;
}

export interface PaddleRow {
  choice: PaddleChoice;
  nights: number;
  rental_cents: number;
}

export async function paddleForRegistration(registrationId: string): Promise<PaddleRow | null> {
  return one<PaddleRow>(
    `SELECT choice, nights, rentalCents AS rental_cents
       FROM dtl_registration_paddles WHERE registrationId = ?`,
    [registrationId]
  );
}
