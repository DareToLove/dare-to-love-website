import "server-only";
import type { RowDataPacket } from "mysql2/promise";
import { exec, one, withTransaction } from "@/lib/db/mysql";
import { getSetting, setSetting } from "@/lib/queries/lessons";
import { DINK_AND_DASH_LABEL } from "@/lib/dink-and-dash";

/**
 * The Dink & Dash package, run automatically (2026-12-11).
 *
 * Staff only ever mark nights as Dink & Dash. The tournament package each court
 * needs is created here, the first time the court's registration page is
 * opened with a Dink & Dash night coming up, at one club-wide price. It is
 * still a real row in dtl_price_options - a registration has to point at one,
 * and the card checkout, e-transfer, tax, refunds, rosters and the admin list
 * all read the package's name and price from it - so payments work exactly as
 * they do for any drop-in. Staff just never see or add it.
 */

export const DINK_AND_DASH_PRICE_SETTING = "dink_and_dash_price_cents";
export const DINK_AND_DASH_REGULAR_SETTING = "dink_and_dash_regular_cents";

/** LM's numbers: "reg $25, on for $15". Used until staff set their own. */
const DEFAULT_PRICE_CENTS = 1500;
const DEFAULT_REGULAR_CENTS = 2500;

export interface DinkAndDashPrices {
  priceCents: number;
  /** Shown struck through when above the price; null shows the price alone. */
  regularCents: number | null;
}

function centsOr(raw: string | null, fallback: number | null): number | null {
  if (raw === null) return fallback;
  if (raw === "none") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

export async function getDinkAndDashPrices(): Promise<DinkAndDashPrices> {
  const [price, regular] = await Promise.all([
    getSetting(DINK_AND_DASH_PRICE_SETTING),
    getSetting(DINK_AND_DASH_REGULAR_SETTING),
  ]);
  return {
    priceCents: centsOr(price, DEFAULT_PRICE_CENTS) ?? DEFAULT_PRICE_CENTS,
    regularCents: centsOr(regular, DEFAULT_REGULAR_CENTS),
  };
}

/**
 * Sets the club-wide tournament price and applies it to every court's package
 * at once. Bookings already made keep what they paid: a registration stores
 * its own amount.
 */
export async function setDinkAndDashPrices(prices: DinkAndDashPrices): Promise<void> {
  await setSetting(DINK_AND_DASH_PRICE_SETTING, String(prices.priceCents));
  // "none" rather than empty: an empty setting reads as "never set" and would
  // bring the $25 default back.
  await setSetting(
    DINK_AND_DASH_REGULAR_SETTING,
    prices.regularCents === null ? "none" : String(prices.regularCents)
  );
  await exec(
    `UPDATE dtl_price_options SET amountCents = ?, regularCents = ? WHERE kind = 'dropin' AND dinkAndDash = 1`,
    [prices.priceCents, prices.regularCents]
  );
}

/**
 * Makes sure a court has its tournament package, creating it at the club-wide
 * price if not. Safe to call on every page view: the check is one indexed read,
 * and the court's own row is locked while it checks and inserts, so two people
 * opening the page together cannot both create one.
 */
export async function ensureDinkAndDashPackage(sessionId: string): Promise<void> {
  const prices = await getDinkAndDashPrices();
  await withTransaction(async (conn) => {
    // Serializes everyone ensuring this court. A court that no longer exists
    // locks nothing and gets nothing.
    const [court] = await conn.query<RowDataPacket[]>(
      `SELECT id FROM dtl_sessions WHERE id = ? FOR UPDATE`,
      [sessionId]
    );
    if (court.length === 0) return;
    const [existing] = await conn.query<RowDataPacket[]>(
      `SELECT id FROM dtl_price_options WHERE sessionId = ? AND kind = 'dropin' AND dinkAndDash = 1 LIMIT 1`,
      [sessionId]
    );
    if (existing.length > 0) return;
    await conn.query(
      `INSERT INTO dtl_price_options (sessionId, kind, dinkAndDash, label, amountCents, regularCents)
       VALUES (?, 'dropin', 1, ?, ?, ?)`,
      [sessionId, DINK_AND_DASH_LABEL, prices.priceCents, prices.regularCents]
    );
  });
}

/**
 * What the court's ordinary drop-in night costs, or null when it sells none.
 * An ordinary drop-in code spent on the tournament is worth this much a night
 * (codeNightValueCents in src/lib/dink-and-dash.ts). The cheapest ordinary
 * drop-in if a court somehow has two, so a code is never worth more than the
 * night it was meant for.
 */
export async function ordinaryDropinCents(sessionId: string): Promise<number | null> {
  const row = await one<{ cents: number | null }>(
    `SELECT MIN(amountCents) AS cents FROM dtl_price_options
      WHERE sessionId = ? AND kind = 'dropin' AND dinkAndDash = 0`,
    [sessionId]
  );
  return row?.cents == null ? null : Number(row.cents);
}
