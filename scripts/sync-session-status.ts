/**
 * Push `status` from the master schedule into the already-seeded database.
 *
 * A session's status ("open", "full", "training") is the one schedule field
 * with no admin control: staff can cancel a single night from /admin/calendar,
 * but nothing there closes a court for the season. The only other way to move
 * it is `npm run seed`, which deletes every real registration first - not an
 * option mid-season.
 *
 * So: edit `status` in scripts/data/schedule-2026-27.ts, then run this. It
 * touches nothing but the status column, and only where the database disagrees
 * with the file.
 *
 *   npm run sync:status -- --dry-run   # show what would change
 *   npm run sync:status                # apply
 *
 * Sessions are matched on program + location name + address + weekday, because
 * a school hosts more than one sport and `dtl_locations.name` is not unique.
 */
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import mysql from "mysql2/promise";
import { SCHEDULE_2026_27 } from "./data/schedule-2026-27";

// Minimal .env loader, same precedence as seed.ts and Next.js: .env.local wins.
for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

const DRY_RUN = process.argv.includes("--dry-run");
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type SessionRow = {
  id: number;
  status: string;
  weekday: number;
  name: string;
  address: string;
  slug: string;
};

async function main() {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error("DATABASE_URL is not set");

  const url = new URL(rawUrl);
  const connection = await mysql.createConnection({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    ssl: { rejectUnauthorized: false },
    connectTimeout: 20000,
  });

  const [rows] = await connection.query<mysql.RowDataPacket[]>(
    `SELECT s.id, s.status, s.weekday, l.name, l.address, p.slug
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId`
  );
  const sessions = rows as SessionRow[];

  const key = (slug: string, name: string, address: string, weekday: number) =>
    `${slug}|${name}|${address}|${weekday}`;
  const byKey = new Map(
    sessions.map((row) => [key(row.slug, row.name, row.address, row.weekday), row])
  );

  const changes: Array<{ row: SessionRow; from: string; to: string; label: string }> = [];
  const missing: string[] = [];

  for (const entry of SCHEDULE_2026_27) {
    const label = `${entry.name} (${entry.program}, ${DAY_NAMES[entry.weekday]})`;
    const row = byKey.get(key(entry.program, entry.name, entry.address, entry.weekday));
    if (!row) {
      missing.push(label);
      continue;
    }
    if (row.status !== entry.status) {
      changes.push({ row, from: row.status, to: entry.status, label });
    }
  }

  if (missing.length > 0) {
    console.log(`not in the database (${missing.length}) - run npm run seed if this is a new venue:`);
    for (const label of missing) console.log(`  ${label}`);
    console.log("");
  }

  if (changes.length === 0) {
    console.log(`no status changes: all ${sessions.length} sessions already match the schedule`);
    await connection.end();
    return;
  }

  for (const change of changes) {
    console.log(`${DRY_RUN ? "would set" : "setting"} ${change.label}: ${change.from} -> ${change.to}`);
    if (!DRY_RUN) {
      await connection.execute(`UPDATE dtl_sessions SET status = ? WHERE id = ?`, [
        change.to,
        change.row.id,
      ]);
    }
  }

  console.log(
    `\n${DRY_RUN ? "dry run: " : ""}${changes.length} session${changes.length === 1 ? "" : "s"} ` +
      `${DRY_RUN ? "would change" : "updated"}`
  );
  await connection.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
