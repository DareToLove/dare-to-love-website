import "server-only";
import { q } from "@/lib/db/mysql";
import type { RegForCapacity } from "@/lib/capacity";

/**
 * Loads the non-cancelled registrations for the given sessions in the exact
 * shape the pure capacity math wants (kind + season window + picked drop-in
 * date ids). One grouped query replaces Supabase's nested join select; drop-in
 * date ids arrive via GROUP_CONCAT and are split back into an array.
 */
export async function loadCapacityRegs(
  sessionIds: string[]
): Promise<(RegForCapacity & { session_id: string })[]> {
  if (sessionIds.length === 0) return [];
  const placeholders = sessionIds.map(() => "?").join(",");
  const rows = await q<{
    session_id: string;
    kind: string;
    window_start: string | null;
    window_end: string | null;
    date_ids: string | null;
  }>(
    `SELECT CAST(r.sessionId AS CHAR) AS session_id,
            po.kind AS kind,
            po.windowStart AS window_start,
            po.windowEnd AS window_end,
            GROUP_CONCAT(rd.sessionDateId) AS date_ids
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
      WHERE r.sessionId IN (${placeholders}) AND r.status <> 'cancelled'
      GROUP BY r.id, r.sessionId, po.kind, po.windowStart, po.windowEnd`,
    sessionIds
  );
  return rows.map((row) => ({
    session_id: row.session_id,
    kind: row.kind,
    window_start: row.window_start,
    window_end: row.window_end,
    dateIds:
      row.kind === "dropin" && row.date_ids ? row.date_ids.split(",") : [],
  }));
}
