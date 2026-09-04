/**
 * Which of our tables are actually on the database, and which are missing.
 *
 * A page that reads a table nobody created fails as "An error occurred in the
 * Server Components render", with the real message stripped out of a production
 * build. That is one migration away from being obvious and one guess away from
 * being a long afternoon, so this asks the database directly:
 *
 *   npm run check:tables
 *
 * It reads only `information_schema` and never writes. Missing columns are
 * checked too, for the two tables an ALTER added rather than a CREATE - a
 * present-but-old table is exactly what breaks registration.
 */
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import type { RowDataPacket } from "mysql2/promise";
import { scriptMysql } from "./mysql";

for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

/** Table, and the migration that creates it, newest work first. */
const EXPECTED: { table: string; migration: string; breaks: string }[] = [
  { table: "dtl_events", migration: "0039_events.sql", breaks: "/events and /admin/events" },
  { table: "dtl_clinics", migration: "0040_clinics.sql", breaks: "/admin/clinics and /clinic/[id]" },
  { table: "dtl_clinic_signups", migration: "0040_clinics.sql", breaks: "clinic sign-ups" },
  { table: "dtl_settings", migration: "0041_lessons_and_groups.sql", breaks: "/admin/lessons" },
  { table: "dtl_lesson_requests", migration: "0041_lessons_and_groups.sql", breaks: "/lessons" },
  { table: "dtl_bundler_lessons", migration: "0041_lessons_and_groups.sql", breaks: "the free bundler lesson" },
  { table: "dtl_group_bookings", migration: "0041_lessons_and_groups.sql", breaks: "/group-booking" },
  { table: "dtl_group_members", migration: "0041_lessons_and_groups.sql", breaks: "/group-booking" },
  { table: "dtl_email_optouts", migration: "0043_email_blasts.sql", breaks: "/admin/email and /unsubscribe" },
  { table: "dtl_email_blasts", migration: "0043_email_blasts.sql", breaks: "/admin/email" },
  { table: "dtl_email_blast_sends", migration: "0043_email_blasts.sql", breaks: "resuming a send" },
  { table: "dtl_coaches", migration: "0004_dare_booking_mysql.sql", breaks: "/admin/coaches" },
  { table: "dtl_coach_assignments", migration: "0004_dare_booking_mysql.sql", breaks: "/admin/coaches" },
  { table: "dtl_night_subs", migration: "0038_night_subs.sql", breaks: "the sub link" },
  { table: "dtl_member_sanctions", migration: "0037_member_sanctions.sql", breaks: "bans and warnings" },
];

/** Columns an ALTER added to a table that already existed. */
const EXPECTED_COLUMNS: { table: string; column: string; migration: string; breaks: string }[] = [
  { table: "dtl_registrations", column: "region", migration: "0042_registration_region.sql", breaks: "**every registration**" },
  { table: "dtl_registrations", column: "country", migration: "0042_registration_region.sql", breaks: "**every registration**" },
  { table: "dtl_registrations", column: "consentRequestedAt", migration: "0043_email_blasts.sql", breaks: "the consent chase" },
  { table: "dtl_registrations", column: "waiverAcceptedAt", migration: "0034_waiver_consent_record.sql", breaks: "consent records" },
  // dtl_events was created once with snake_case names by mistake. Every query
  // reads camelCase, so a table with the old names is present and useless.
  { table: "dtl_events", column: "eventDate", migration: "0039_events.sql (corrected)", breaks: "/events and /admin/events" },
  { table: "dtl_events", column: "locationName", migration: "0039_events.sql (corrected)", breaks: "/events and /admin/events" },
  { table: "dtl_events", column: "priceCents", migration: "0039_events.sql (corrected)", breaks: "/events and /admin/events" },
  { table: "dtl_events", column: "signupUrl", migration: "0039_events.sql (corrected)", breaks: "/events and /admin/events" },
  { table: "dtl_events", column: "cancelledAt", migration: "0039_events.sql (corrected)", breaks: "/events and /admin/events" },
];

async function main() {
  const db = scriptMysql();

  const [tableRows] = await db.query<(RowDataPacket & { TABLE_NAME: string })[]>(
    `SELECT TABLE_NAME FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'dtl\\_%'`
  );
  const present = new Set(tableRows.map((row) => String(row.TABLE_NAME)));

  const [columnRows] = await db.query<(RowDataPacket & { TABLE_NAME: string; COLUMN_NAME: string })[]>(
    `SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'dtl\\_%'`
  );
  const columns = new Set(
    columnRows.map((row) => `${row.TABLE_NAME}.${row.COLUMN_NAME}`)
  );

  const missingTables = EXPECTED.filter((item) => !present.has(item.table));
  const missingColumns = EXPECTED_COLUMNS.filter(
    (item) => present.has(item.table) && !columns.has(`${item.table}.${item.column}`)
  );

  console.log(`${present.size} dtl_ tables on this database.\n`);

  if (missingTables.length === 0 && missingColumns.length === 0) {
    console.log("Nothing missing. Every table and column this app reads is there.");
  }

  for (const item of missingTables) {
    console.log(`MISSING TABLE  ${item.table}`);
    console.log(`               apply ${item.migration} - breaks ${item.breaks}\n`);
  }
  for (const item of missingColumns) {
    console.log(`MISSING COLUMN ${item.table}.${item.column}`);
    console.log(`               apply ${item.migration} - breaks ${item.breaks}\n`);
  }

  await db.end();
  // A missing table is a deployment that is already broken, so this exits
  // non-zero: it is worth failing a check step over.
  process.exit(missingTables.length + missingColumns.length > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(String(error));
  process.exit(1);
});
