import "server-only";
import { randomBytes } from "crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { exec, q, withTransaction } from "@/lib/db/mysql";
import { HOLD_MINUTES } from "@/lib/holds";
import { computeSpotsByDate, type RegForCapacity } from "@/lib/capacity";

/** Opaque per-attempt id. 16 bytes of hex fits the CHAR(32) column exactly. */
export function newHoldToken(): string {
  return randomBytes(16).toString("hex");
}

export interface HoldResult {
  ok: true;
  token: string;
  /** Epoch ms, so the browser can count down without parsing a date format. */
  expiresAtMs: number;
}
export interface HoldFailure {
  ok: false;
  error: string;
  /** Dates that were already spoken for, so the form can un-pick them. */
  fullDateIds: string[];
}

/** Live holds per session date, ignoring one token's own rows. */
export async function heldByDate(
  sessionIds: string[],
  exceptToken: string | null
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (sessionIds.length === 0) return out;
  const placeholders = sessionIds.map(() => "?").join(",");
  const rows = await q<{ session_date_id: string; n: number }>(
    `SELECT CAST(sessionDateId AS CHAR) AS session_date_id, COUNT(*) AS n
       FROM dtl_seat_holds
      WHERE sessionId IN (${placeholders})
        AND expiresAt > UTC_TIMESTAMP()
        AND token <> ?
      GROUP BY sessionDateId`,
    [...sessionIds, exceptToken ?? ""]
  );
  for (const r of rows) out.set(r.session_date_id, Number(r.n));
  return out;
}

/** The same read, on a connection already inside a transaction. */
async function heldByDateLocked(
  conn: PoolConnection,
  sessionId: string,
  exceptToken: string
): Promise<Map<string, number>> {
  const [rows] = await conn.query<(RowDataPacket & { session_date_id: string; n: number })[]>(
    `SELECT CAST(sessionDateId AS CHAR) AS session_date_id, COUNT(*) AS n
       FROM dtl_seat_holds
      WHERE sessionId = ? AND expiresAt > UTC_TIMESTAMP() AND token <> ?
      GROUP BY sessionDateId`,
    [sessionId, exceptToken]
  );
  return new Map(rows.map((r) => [r.session_date_id, Number(r.n)]));
}

/**
 * Claims the given nights for `token`, or explains which of them are gone.
 *
 * The whole check runs inside one transaction that opens by locking the session
 * row, so two people reaching for the last spot are serialised rather than both
 * reading "1 left". This is the only place capacity is decided ahead of time;
 * `insertRegistration` still re-checks at the end, because a hold can expire
 * between the two and staff can add people by hand in the meantime.
 *
 * Re-claiming nights the same token already holds is idempotent and does *not*
 * extend the clock: the expiry is the ceiling on how long one attempt can keep a
 * night off the market, and a page that re-asked every minute would erase it.
 */
export async function acquireHold(
  sessionId: string,
  dateIds: string[],
  token: string
): Promise<HoldResult | HoldFailure> {
  if (dateIds.length === 0)
    return { ok: false, error: "Please pick at least one night first.", fullDateIds: [] };

  return withTransaction(async (conn) => {
    // Serialises every hold attempt on this session behind one lock. Sessions
    // are small and holds are short, so the contention is measured in
    // milliseconds; correctness here is worth more than the parallelism.
    await conn.query(`SELECT id FROM dtl_sessions WHERE id = ? FOR UPDATE`, [sessionId]);

    const [capRows] = await conn.query<
      (RowDataPacket & { capacity: number | null; default_capacity: number })[]
    >(
      `SELECT s.capacity, l.defaultCapacity AS default_capacity
         FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
        WHERE s.id = ?`,
      [sessionId]
    );
    if (capRows.length === 0)
      return { ok: false as const, error: "That program was not found.", fullDateIds: [] };
    const capacity = capRows[0].capacity ?? capRows[0].default_capacity;

    const placeholders = dateIds.map(() => "?").join(",");
    const [dateRows] = await conn.query<
      (RowDataPacket & { id: string; play_date: string; status: string })[]
    >(
      `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
         FROM dtl_session_dates WHERE id IN (${placeholders}) AND sessionId = ?`,
      [...dateIds, sessionId]
    );
    if (dateRows.length !== dateIds.length || dateRows.some((d) => d.status !== "available"))
      return {
        ok: false as const,
        error: "One of those nights is no longer on the schedule.",
        fullDateIds: [],
      };

    const [regRows] = await conn.query<
      (RowDataPacket & {
        kind: string;
        window_start: string | null;
        window_end: string | null;
        date_ids: string | null;
      })[]
    >(
      `SELECT po.kind AS kind, po.windowStart AS window_start, po.windowEnd AS window_end,
              GROUP_CONCAT(rd.sessionDateId) AS date_ids
         FROM dtl_registrations r
         JOIN dtl_price_options po ON po.id = r.priceOptionId
         LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
        WHERE r.sessionId = ? AND r.status <> 'cancelled'
        GROUP BY r.id, po.kind, po.windowStart, po.windowEnd`,
      [sessionId]
    );
    const regs: RegForCapacity[] = regRows.map((r) => ({
      kind: r.kind,
      window_start: r.window_start,
      window_end: r.window_end,
      dateIds: r.kind === "dropin" && r.date_ids ? r.date_ids.split(",") : [],
    }));

    const held = await heldByDateLocked(conn, sessionId, token);
    const spots = computeSpotsByDate(
      capacity,
      regs,
      dateRows.map((d) => ({ id: d.id, play_date: d.play_date })),
      held
    );

    const fullDateIds = dateRows.filter((d) => (spots.get(d.id) ?? 0) < 1).map((d) => d.id);
    if (fullDateIds.length > 0)
      return {
        ok: false as const,
        error:
          fullDateIds.length === dateRows.length
            ? "Someone got there first - that night is full."
            : "One of those nights filled up while you were choosing.",
        fullDateIds,
      };

    // Nights dropped from the selection stop being held; the ones kept keep the
    // expiry they were first given.
    await conn.query(
      `DELETE FROM dtl_seat_holds WHERE token = ? AND sessionDateId NOT IN (${placeholders})`,
      [token, ...dateIds]
    );
    // A row this token already holds keeps its expiry: re-picking a night must
    // not extend the window. One that has already lapsed does get a fresh one,
    // or the row would sit there dead - the capacity check ignores it, the
    // insert collides with it, and "check if it's still free" could never
    // succeed for the nights it covers.
    await conn.query(
      `INSERT INTO dtl_seat_holds (token, sessionId, sessionDateId, expiresAt)
       VALUES ${dateIds.map(() => "(?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))").join(",")}
       ON DUPLICATE KEY UPDATE
         expiresAt = IF(expiresAt > UTC_TIMESTAMP(), expiresAt, VALUES(expiresAt))`,
      dateIds.flatMap((id) => [token, sessionId, id, HOLD_MINUTES])
    );

    const [expiryRows] = await conn.query<(RowDataPacket & { expires_at: string })[]>(
      `SELECT MIN(expiresAt) AS expires_at FROM dtl_seat_holds WHERE token = ?`,
      [token]
    );
    // The column is UTC and mysql2 hands it back as a bare string, so the Z has
    // to be added or the browser would read it as local time.
    const expiresAtMs = Date.parse(`${expiryRows[0].expires_at.replace(" ", "T")}Z`);
    return { ok: true as const, token, expiresAtMs };
  });
}

/** Gives the nights back, e.g. when the player switches package or gives up. */
export async function releaseHold(token: string): Promise<void> {
  if (!token) return;
  await exec(`DELETE FROM dtl_seat_holds WHERE token = ?`, [token]);
}

/**
 * Deletes holds that have run out. Nothing depends on this - every read already
 * filters on `expiresAt` - so it is housekeeping, run from the daily cron.
 */
export async function purgeExpiredHolds(): Promise<number> {
  const res = await exec(`DELETE FROM dtl_seat_holds WHERE expiresAt <= UTC_TIMESTAMP()`);
  return res.affectedRows ?? 0;
}
