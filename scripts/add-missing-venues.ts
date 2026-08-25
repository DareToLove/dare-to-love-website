/**
 * Insert venues that are in the master schedule but not yet in the database.
 *
 * `npm run seed` is the normal path from scripts/data/schedule-2026-27.ts into
 * the database, but it deletes every registration first, so it cannot be run
 * once a season is selling. When the club adds a venue mid-season - which they
 * do, by email - this puts just that venue in.
 *
 * Purely additive. It never updates or deletes anything, so a venue that is
 * already there is skipped rather than rebuilt, and no registration is at risk.
 * Rows are written in the same shape seedSchedule() writes them, so a venue
 * added here is indistinguishable from a seeded one.
 *
 *   npm run venues:add -- --dry-run   # what is missing, and what would be written
 *   npm run venues:add                # insert
 *
 * Matching is on program + name + address + weekday: a school hosts more than
 * one sport on more than one night, and `dtl_locations.name` is not unique.
 */
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import mysql from "mysql2/promise";
import { SCHEDULE_2026_27, DROPIN_CENTS, type ScheduleSession } from "./data/schedule-2026-27";

for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

const DRY_RUN = process.argv.includes("--dry-run");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * What makes a venue the one already in the database. Start time is part of it
 * because a school can host the same sport on the same night twice - an early
 * gym and a late one - and without it the second booking is read as a duplicate
 * of the first and silently never inserted.
 */
const key = (
  program: string,
  name: string,
  address: string,
  weekday: number,
  startTime: string
) => `${program}|${name}|${address}|${weekday}|${startTime}`;

/**
 * One venue, in a transaction. Five inserts have to land together: a session
 * with no price options is a court the site offers and cannot sell, and this
 * writes to a live mid-season database, where a half-written venue is worse
 * than no venue at all.
 */
async function insertVenue(connection: mysql.Connection, entry: ScheduleSession, programId: number) {
  const exec = async (sql: string, params: unknown[]) => {
    const [result] = await connection.query<mysql.ResultSetHeader>(sql, params);
    return result;
  };

  const location = await exec(
    `INSERT INTO dtl_locations (name, address, city, lat, lng, entryNotes, gymNotes, defaultCapacity)
     VALUES (?,?,?,?,?,?,?,?)`,
    [entry.name, entry.address, entry.city, entry.lat, entry.lng, entry.entryNotes,
     entry.courtNotes, entry.capacity]
  );

  const seasonStart = entry.dates[0].date;
  const seasonEnd = entry.dates[entry.dates.length - 1].date;

  const session = await exec(
    `INSERT INTO dtl_sessions
       (programId, locationId, weekday, startTime, endTime, seasonStart, seasonEnd,
        capacity, skillLevel, courtNotes, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [programId, location.insertId, entry.weekday, entry.startTime, entry.endTime,
     seasonStart, seasonEnd, entry.capacity, entry.skillLevel, entry.courtNotes, entry.status]
  );

  const seasonLabel =
    entry.priceKind === "session"
      ? `Winter session (${monthLabel(seasonStart)}–${monthLabel(seasonEnd)})`
      : `Full season (${monthLabel(seasonStart)}–${monthLabel(seasonEnd)})`;

  await exec(
    `INSERT INTO dtl_price_options (sessionId, kind, label, amountCents, windowStart, windowEnd)
     VALUES (?,?,?,?,?,?)`,
    [session.insertId, entry.priceKind, seasonLabel, entry.amountCents, seasonStart, seasonEnd]
  );

  // Training Ground is a coached block sold whole, with no drop-in rate.
  if (entry.status !== "training") {
    await exec(
      `INSERT INTO dtl_price_options (sessionId, kind, label, amountCents) VALUES (?,?,?,?)`,
      [session.insertId, "dropin", "Drop-in", DROPIN_CENTS]
    );
  }

  await connection.query(
    `INSERT INTO dtl_session_dates (sessionId, playDate, status, isDinkAndDash) VALUES ?`,
    [entry.dates.map((d) => [
      session.insertId, d.date, d.cancelled ? "cancelled" : "available", d.dinkAndDash ? 1 : 0,
    ])]
  );
}

/**
 * insertVenue, all of it or none of it. Five inserts have to land together: a
 * session with no price options is a court the site offers and cannot sell, and
 * this writes to a live mid-season database, where a half-written venue is
 * worse than no venue at all.
 */
async function insertVenueAtomically(
  connection: mysql.Connection,
  entry: ScheduleSession,
  programId: number
) {
  await connection.beginTransaction();
  try {
    await insertVenue(connection, entry, programId);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    ssl: { rejectUnauthorized: false },
    connectTimeout: 20000,
  });

  const [programRows] = await connection.query<mysql.RowDataPacket[]>(
    `SELECT id, slug FROM dtl_programs`
  );
  const programId = new Map(programRows.map((row) => [row.slug as string, row.id as number]));

  const [existingRows] = await connection.query<mysql.RowDataPacket[]>(
    `SELECT p.slug, l.name, l.address, s.weekday, s.startTime
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId`
  );
  const existing = new Set(
    // MySQL hands a TIME column back as "20:15:00"; the schedule writes "20:15".
    existingRows.map((row) =>
      key(row.slug, row.name, row.address, row.weekday, String(row.startTime).slice(0, 5))
    )
  );

  const missing = SCHEDULE_2026_27.filter(
    (entry) =>
      !existing.has(
        key(entry.program, entry.name, entry.address, entry.weekday, entry.startTime.slice(0, 5))
      )
  );

  console.log(
    `${SCHEDULE_2026_27.length} venues in the schedule, ${existing.size} sessions in the database\n`
  );

  if (missing.length === 0) {
    console.log("nothing missing: every scheduled venue is already in the database");
    await connection.end();
    return;
  }

  let written = 0;
  for (const entry of missing) {
    const playable = entry.dates.filter((d) => !d.cancelled).length;
    const label =
      `${entry.name} (${entry.program}, ${DAY_NAMES[entry.weekday]} ` +
      `${entry.startTime}-${entry.endTime}), ${playable}/${entry.dates.length} nights playable, ` +
      `$${(entry.amountCents / 100).toFixed(0)} ${entry.priceKind}`;

    // Resolved before the dry-run branch, so a dry run reports the same skips
    // the real run would, rather than promising a venue it cannot write.
    const id = programId.get(entry.program);
    if (id === undefined) {
      console.log(`SKIP ${entry.name}: no program row for "${entry.program}"`);
      continue;
    }

    written++;
    if (DRY_RUN) {
      console.log(`would add  ${label}`);
      continue;
    }

    await insertVenueAtomically(connection, entry, id);
    console.log(`added  ${label}`);
  }

  console.log(
    `\n${DRY_RUN ? "dry run: " : ""}${written} venue${written === 1 ? "" : "s"} ` +
      `${DRY_RUN ? "would be added" : "added"}` +
      (written < missing.length ? `, ${missing.length - written} skipped` : "")
  );
  await connection.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
