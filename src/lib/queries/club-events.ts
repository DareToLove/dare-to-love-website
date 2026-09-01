import "server-only";
import { q, one, exec } from "@/lib/db/mysql";
import { hasMysqlErrorCode } from "@/lib/mysql-error";
import { slugifyEventTitle, type ClubEvent } from "@/lib/club-events";

/**
 * Club events: the database half of src/lib/club-events.ts.
 *
 * Every rule about what a player sees lives in that file and is tested without
 * a database. This one only fetches and writes.
 */

const EVENT_COLS = `CAST(id AS CHAR) AS id, slug, title, summary, description,
  DATE_FORMAT(eventDate, '%Y-%m-%d') AS event_date,
  startTime AS start_time, endTime AS end_time,
  locationName AS location_name, address, priceCents AS price_cents,
  signupUrl AS signup_url, published,
  DATE_FORMAT(cancelledAt, '%Y-%m-%d %H:%i:%s') AS cancelled_at`;

/** MySQL hands TINYINT(1) back as 0/1; the rest of the app wants a boolean. */
function toEvent(row: ClubEvent): ClubEvent {
  return { ...row, published: Boolean(row.published) };
}

/** Everything published, for the events page. Ordering is the caller's job. */
export async function publishedEvents(): Promise<ClubEvent[]> {
  const rows = await q<ClubEvent>(
    `SELECT ${EVENT_COLS} FROM dtl_events WHERE published = 1 ORDER BY eventDate`
  );
  return rows.map(toEvent);
}

/** Everything, drafts included, for the admin screen. */
export async function allEvents(): Promise<ClubEvent[]> {
  const rows = await q<ClubEvent>(`SELECT ${EVENT_COLS} FROM dtl_events ORDER BY eventDate DESC`);
  return rows.map(toEvent);
}

export async function eventBySlug(slug: string): Promise<ClubEvent | null> {
  const row = await one<ClubEvent>(`SELECT ${EVENT_COLS} FROM dtl_events WHERE slug = ?`, [slug]);
  return row ? toEvent(row) : null;
}

export interface SaveEventInput {
  id?: string;
  title: string;
  summary: string;
  description: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  locationName: string;
  address: string;
  priceCents: number;
  signupUrl: string;
  published: boolean;
}

/**
 * Creates or updates one event.
 *
 * The slug is derived from the title and made unique by appending a number,
 * because two "Money Balls" a year apart are both real and neither should have
 * to be renamed to be saved. An existing event keeps the slug it was given:
 * a link the club has already sent out has to keep working after an edit.
 */
export async function saveEvent(input: SaveEventInput): Promise<{ id: string; slug: string }> {
  if (input.id) {
    await exec(
      `UPDATE dtl_events
          SET title = ?, summary = ?, description = ?, eventDate = ?, startTime = ?, endTime = ?,
              locationName = ?, address = ?, priceCents = ?, signupUrl = ?, published = ?
        WHERE id = ?`,
      [
        input.title,
        input.summary,
        input.description || null,
        input.eventDate,
        input.startTime,
        input.endTime,
        input.locationName,
        input.address,
        input.priceCents,
        input.signupUrl,
        input.published ? 1 : 0,
        input.id,
      ]
    );
    const row = await one<{ slug: string }>(`SELECT slug FROM dtl_events WHERE id = ?`, [input.id]);
    return { id: input.id, slug: row?.slug ?? "" };
  }

  const base = slugifyEventTitle(input.title) || "event";
  for (let attempt = 0; attempt < 20; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    try {
      const result = await exec(
        `INSERT INTO dtl_events
           (slug, title, summary, description, eventDate, startTime, endTime,
            locationName, address, priceCents, signupUrl, published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          slug,
          input.title,
          input.summary,
          input.description || null,
          input.eventDate,
          input.startTime,
          input.endTime,
          input.locationName,
          input.address,
          input.priceCents,
          input.signupUrl,
          input.published ? 1 : 0,
        ]
      );
      return { id: String(result.insertId), slug };
    } catch (error) {
      // Only a clash on the unique slug is worth another go; anything else is
      // a real failure and retrying it twenty times helps nobody.
      if (!hasMysqlErrorCode(error, "ER_DUP_ENTRY")) throw error;
    }
  }
  throw new Error("Could not find a free web address for that event name");
}

/** Cancels an event, or takes the cancellation back. */
export async function setEventCancelled(id: string, cancelled: boolean): Promise<void> {
  await exec(`UPDATE dtl_events SET cancelledAt = ${cancelled ? "NOW()" : "NULL"} WHERE id = ?`, [id]);
}

export async function deleteEvent(id: string): Promise<void> {
  await exec(`DELETE FROM dtl_events WHERE id = ?`, [id]);
}
