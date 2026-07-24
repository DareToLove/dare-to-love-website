/**
 * Runs a .sql file against the Aiven MySQL DB in DATABASE_URL.
 * Use for the dtl_ table migration, no Aiven login or GUI needed.
 *
 * Usage:
 *   npm run migrate -- supabase/migrations/0004_dare_booking_mysql.sql
 *
 * Requires DATABASE_URL in .env.local or .env.
 */
import mysql from "mysql2/promise";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const sqlPath = process.argv[2];
if (!sqlPath) {
  console.error("Usage: npm run migrate -- <path/to/file.sql>");
  process.exit(1);
}
const raw = process.env.DATABASE_URL;
if (!raw) {
  console.error("Missing DATABASE_URL in .env.local / .env");
  process.exit(1);
}

async function main() {
  const sql = readFileSync(resolve(process.cwd(), sqlPath), "utf8");
  const u = new URL(raw!);
  const conn = await mysql.createConnection({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace(/^\//, ""),
    ssl: { rejectUnauthorized: false },
    multipleStatements: true, // the migration is a trusted, in-repo file
  });
  await conn.query(sql);
  const [rows] = await conn.query("SHOW TABLES LIKE 'dtl_%'");
  console.log(`\n✅ Ran ${sqlPath}`);
  console.log(`   dtl_ tables now present: ${(rows as Record<string, string>[]).length}`);
  for (const r of rows as Record<string, string>[]) console.log(`   - ${Object.values(r)[0]}`);
  await conn.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
