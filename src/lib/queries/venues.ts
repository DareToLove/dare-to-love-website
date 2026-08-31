import "server-only";
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { q, withTransaction } from "@/lib/db/mysql";
import { mergeNights, seasonDates } from "@/lib/venue-dates";
import { seasonPriceLabel } from "@/lib/season-label";
import { validateNewVenue, type NewVenueInput } from "@/lib/venue-validate";

export type { NewVenueInput };

/**
 * Creating a venue from the admin dashboard.
 *
 * Until now the only way a location existed was `npm run seed` from the club's
 * transcribed master schedule, or `scripts/add-missing-venues.ts` for one the
 * club added by email. Neither is reachable by staff, so on 2026-08-29 Lillian
 * had a gym she could not put on the site. This is the same five inserts those
 * scripts do, from a form instead of a .docx.
 *
 * `lat`/`lng` are left null: the seeded rows carry coordinates transcribed from
 * the master, and nothing here geocodes. A venue with no coordinates lists and
 * sells normally and simply does not pin on the map.
 */

export type CreateVenueResult =
  | { ok: true; sessionId: string; nights: number }
  | { ok: false; error: string };

/**
 * Location, session, price options and every play date, or none of them.
 *
 * A session with no price options is a court the site advertises and cannot
 * sell, and a session with no dates is one the calendar renders empty - so a
 * half-written venue is worse than no venue. This runs on the live mid-season
 * database, hence the transaction.
 */
export async function createVenue(input: NewVenueInput): Promise<CreateVenueResult> {
  const valid = validateNewVenue(input);
  if (!valid.ok) return valid;

  const { dates, error } = seasonDates(input.weekday, input.seasonStart, input.seasonEnd);
  if (error) return { ok: false, error };

  // The weekly nights plus anything typed in by hand, in date order and with no
  // date written twice. An extra night may carry its own hours; everything
  // downstream already reads COALESCE(the night's time, the session's).
  const nights = mergeNights(dates, input.extraNights);

  const program = await q<{ id: number }>(
    `SELECT id FROM dtl_programs WHERE slug = ? AND active = 1`,
    [input.programSlug]
  );
  if (program.length === 0) return { ok: false, error: "That program was not found." };
  const programId = program[0].id;

  // A school hosts more than one sport on more than one night, so the same name
  // twice is normal; the same name at the same address on the same weekday at
  // the same time is a double submit. Matched the way add-missing-venues.ts
  // matches, so the two agree on what "already there" means.
  const clash = await q<{ c: number }>(
    `SELECT COUNT(*) AS c
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.programId = ? AND l.name = ? AND l.address = ?
        AND s.weekday = ? AND s.startTime = ?`,
    [programId, input.name.trim(), input.address.trim(), input.weekday, `${input.startTime}:00`]
  );
  if ((clash[0]?.c ?? 0) > 0) {
    return { ok: false, error: "That venue already exists on that night at that time." };
  }

  const firstNight = dates[0];
  const lastNight = dates[dates.length - 1];
  // Shared with scripts/seed.ts: a venue added here has to be indistinguishable
  // from one seeded out of the master schedule, label included.
  const seasonLabel = seasonPriceLabel(input.priceKind, firstNight, lastNight);

  try {
    const sessionId = await withTransaction(async (conn: PoolConnection) => {
      const run = async (sql: string, params: unknown[]) => {
        const [res] = await conn.query<ResultSetHeader>(sql, params);
        return res;
      };

      const location = await run(
        `INSERT INTO dtl_locations
           (name, address, city, lat, lng, entryNotes, gymNotes, defaultCapacity)
         VALUES (?,?,?,?,?,?,?,?)`,
        [
          input.name.trim(),
          input.address.trim(),
          input.city.trim(),
          null,
          null,
          input.entryNotes.trim(),
          input.courtNotes.trim(),
          input.capacity,
        ]
      );

      const session = await run(
        `INSERT INTO dtl_sessions
           (programId, locationId, weekday, startTime, endTime, seasonStart, seasonEnd,
            capacity, skillLevel, courtNotes, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [
          programId,
          location.insertId,
          input.weekday,
          input.startTime,
          input.endTime,
          // The season runs from the first night actually played to the last,
          // not from whatever the form's range happened to open on.
          firstNight,
          lastNight,
          input.capacity,
          input.skillLevel.trim(),
          input.courtNotes.trim(),
          input.status,
        ]
      );

      await run(
        `INSERT INTO dtl_price_options (sessionId, kind, label, amountCents, windowStart, windowEnd)
         VALUES (?,?,?,?,?,?)`,
        [session.insertId, input.priceKind, seasonLabel, input.amountCents, firstNight, lastNight]
      );

      if (input.dropinCents !== null) {
        await run(
          `INSERT INTO dtl_price_options (sessionId, kind, label, amountCents) VALUES (?,?,?,?)`,
          [session.insertId, "dropin", "Drop-in", input.dropinCents]
        );
      }

      await conn.query(
        `INSERT INTO dtl_session_dates
           (sessionId, playDate, startTime, endTime, status, isDinkAndDash) VALUES ?`,
        [
          nights.map((n) => [
            session.insertId,
            n.date,
            n.startTime,
            n.endTime,
            "available",
            0,
          ]),
        ]
      );

      return String(session.insertId);
    });

    return { ok: true, sessionId, nights: nights.length };
  } catch (e) {
    console.error("createVenue failed", e);
    return { ok: false, error: "Something went wrong saving that venue. Nothing was written." };
  }
}

export async function listPrograms(): Promise<{ slug: string; name: string }[]> {
  return q<{ slug: string; name: string }>(
    `SELECT slug, name FROM dtl_programs WHERE active = 1 ORDER BY name`
  );
}
