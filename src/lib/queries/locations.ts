import "server-only";
import { q } from "@/lib/db/mysql";
import { computeSpotsByDate } from "@/lib/capacity";
import { loadCapacityRegs } from "@/lib/queries/capacity-db";
import { heldByDate } from "@/lib/queries/holds";
import { todayToronto } from "@/lib/dates";
import { isPriceOptionOnSale, type SaleWindow } from "@/lib/pricing";
import { ageBand, publicSkillBand } from "@/lib/skill-band";

export interface SessionCardData {
  sessionId: string;
  locationName: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  dayLabel: string;
  timeLabel: string;
  priceFromCents: number;
  spotsLeftNext: number;
  nextDate: string | null;
  photoUrl: string | null;
  entryNotes: string | null;
  /**
   * Whether a full card may offer "View calendar". A public court always
   * may - drop-ins open when a bundler skips a night. A private court may only
   * when the club has switched it on: its ambassador decides who plays, and a
   * button to a page that turns the visitor away is worse than no button.
   */
  dropinsOffered: boolean;
  /** "Ages 11-14" on a youth court, else null. See ageBand(). */
  ageGroup: string | null;
  /**
   * The same "Who plays" wording the booking page shows, so a beginner learns
   * a night is 3.5+ before pressing Register rather than after. Empty on a
   * youth court, whose age range is already `ageGroup`. See publicSkillBand().
   */
  whoPlays: string;
}

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export function formatTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${ampm}` : `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

interface SessionRow {
  id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  capacity: number | null;
  loc_name: string;
  loc_address: string;
  loc_city: string;
  loc_lat: number | null;
  loc_lng: number | null;
  loc_default_capacity: number;
  loc_photo_url: string | null;
  loc_entry_notes: string | null;
  status: string;
  skill_level: string;
  /** 1 when a gate row exists for this session - the court belongs to a group. */
  gated: number;
  allow_dropins: number | null;
}

/**
 * Sessions for a program with live capacity at their next available date.
 */
export async function getSessionsByProgram(slug: string): Promise<SessionCardData[]> {
  const today = todayToronto();

  let sessions: SessionRow[];
  try {
    sessions = await q<SessionRow>(
      `SELECT CAST(s.id AS CHAR) AS id, s.weekday, s.startTime AS start_time, s.endTime AS end_time,
              s.capacity, s.status, s.skillLevel AS skill_level,
              l.name AS loc_name, l.address AS loc_address, l.city AS loc_city,
              l.lat AS loc_lat, l.lng AS loc_lng, l.defaultCapacity AS loc_default_capacity,
              l.photoUrl AS loc_photo_url, l.entryNotes AS loc_entry_notes,
              (a.id IS NOT NULL) AS gated, a.allowDropins AS allow_dropins
         FROM dtl_sessions s
         JOIN dtl_locations l ON l.id = s.locationId
         JOIN dtl_programs p ON p.id = s.programId
         LEFT JOIN dtl_session_access a ON a.sessionId = s.id
        WHERE p.slug = ? AND s.active = 1`,
      [slug]
    );
  } catch (e) {
    // Not configured yet (pre-launch build/dev without keys): show empty list.
    console.warn(String(e));
    return [];
  }
  if (!sessions.length) return [];

  const sessionIds = sessions.map((s) => s.id);
  const placeholders = sessionIds.map(() => "?").join(",");

  const nextDates = await q<{ id: string; session_id: string; play_date: string }>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, playDate AS play_date
       FROM dtl_session_dates
      WHERE sessionId IN (${placeholders}) AND playDate >= ? AND status = 'available'
      ORDER BY playDate`,
    [...sessionIds, today]
  );

  const prices = await q<{ session_id: string; amount_cents: number } & SaleWindow>(
    `SELECT CAST(sessionId AS CHAR) AS session_id, amountCents AS amount_cents,
            saleStart AS sale_start, saleEnd AS sale_end
       FROM dtl_price_options WHERE sessionId IN (${placeholders})`,
    sessionIds
  );

  const regs = await loadCapacityRegs(sessionIds);
  // Seats somebody is part-way through booking are not on offer here. A court
  // listed as having one spot left, which then refuses the next person to click
  // it, is worse than one honestly listed as full for ten minutes.
  const held = await heldByDate(sessionIds, null);

  return sessions.map((s) => {
    const next = nextDates.find((d) => d.session_id === s.id) ?? null;
    const capacity = s.capacity ?? s.loc_default_capacity;
    let left = 0;
    if (next) {
      const sessionRegs = regs.filter((r) => r.session_id === s.id);
      left =
        computeSpotsByDate(
          capacity,
          sessionRegs,
          [{ id: next.id, play_date: next.play_date }],
          held
        ).get(next.id) ?? 0;
    }

    const onSale = prices.filter(
      (price) => price.session_id === s.id && isPriceOptionOnSale(price, today)
    );
    const priceFrom = onSale.length ? Math.min(...onSale.map((p) => p.amount_cents)) : 0;

    return {
      sessionId: s.id,
      locationName: s.loc_name,
      address: s.loc_address,
      city: s.loc_city,
      lat: s.loc_lat,
      lng: s.loc_lng,
      dayLabel: DAY_LABELS[s.weekday],
      timeLabel: `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
      priceFromCents: priceFrom,
      // A court the club has closed for the season reads as full here, whatever
      // the capacity maths says. Without this the finder card offers a Register
      // button that lands on a page saying the session is full. A private
      // group's court is the same to the public: full, never "private" - the
      // card does not say whose court it is, only that there is no room.
      spotsLeftNext: s.status === "full" || s.gated ? 0 : left,
      nextDate: next?.play_date ?? null,
      photoUrl: s.loc_photo_url ?? null,
      entryNotes: s.loc_entry_notes ?? null,
      dropinsOffered: !s.gated || Boolean(s.allow_dropins),
      ageGroup: ageBand(s.skill_level ?? ""),
      whoPlays: ageBand(s.skill_level ?? "") ? "" : publicSkillBand(s.skill_level ?? ""),
    };
  });
}
