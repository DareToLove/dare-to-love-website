/**
 * Apply one migration file to the database, a statement at a time.
 *
 * Migrations here are run by hand (AGENTS.md: "applied manually via the Supabase
 * dashboard SQL editor"), which works right up until somebody forgets one. The
 * sister app lost its entire sign-in that way - see the note in
 * PKL-Court-Connect/scripts/check-schema-drift.ts.
 *
 * MySQL DDL is not transactional. There is no rollback, so this stops at the
 * first error and says exactly which statements landed and which did not,
 * rather than failing silently half-way.
 *
 *   npm run migrate -- 0022_session_date_full.sql --dry-run
 *   npm run migrate -- 0022_session_date_full.sql
 *
 * A bare file name is resolved inside supabase/migrations/; a path to the file
 * works too, because that is what this repo's own migration headers tell you to
 * type and they predate the rename from run-migration.ts.
 *
 * This runs against the database shared with PKLball+. It refuses any statement
 * naming a table outside the `dtl_` prefix - the same boundary
 * src/lib/sql-tables.test.ts enforces at build time, applied here at the one
 * moment it could actually destroy that app's data.
 */
import { existsSync, readFileSync } from "fs";
import { resolve } from "path";
import mysql from "mysql2/promise";
import { foreignTables } from "../src/lib/sql-tables";
import { normalizeCaCert } from "../src/lib/db-ssl";

for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2];
  }
}

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run");
const fileName = args.find((arg) => !arg.startsWith("--"));

/** Whole-line `--` comments only; splitting on `;` is safe for these files. */
function statementsFrom(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((statement) => statement.trim())
    .filter(Boolean);
}

async function main() {
  if (!fileName) {
    console.error("Usage: npm run migrate -- <file.sql> [--dry-run]");
    process.exit(2);
  }
  // A path that already names the migrations directory is trimmed back to the
  // bare file name first, so both call styles land on the same file rather than
  // resolving to supabase/migrations/supabase/migrations/....
  const bare = fileName.replace(/\\/g, "/").replace(/^\.?\/?supabase\/migrations\//, "");
  const path = resolve(process.cwd(), "supabase/migrations", bare);
  if (!existsSync(path)) {
    console.error(`No such migration: ${path}`);
    process.exit(2);
  }
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not set");
    process.exit(2);
  }

  const statements = statementsFrom(readFileSync(path, "utf8"));

  // The shared-database guard, before anything is sent.
  const trespass = statements.flatMap((statement) =>
    foreignTables(statement).map((table) => `${table.name} in: ${statement.slice(0, 60)}`)
  );
  if (trespass.length > 0) {
    console.error("Refusing to run - this migration names tables PKLball+ owns:");
    for (const line of trespass) console.error(`  ${line}`);
    process.exit(1);
  }

  // Verified TLS when the Aiven project CA is present, the same way the app
  // connects. This is the one script that sends DDL to the shared production
  // database, so it is the worst possible place to skip peer verification.
  const ca = normalizeCaCert(process.env.DATABASE_CA_CERT);
  const url = new URL(process.env.DATABASE_URL);
  const connection = await mysql.createConnection({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    ssl: ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false },
    connectTimeout: 20000,
  });
  if (!ca) {
    console.log(
      "warning: DATABASE_CA_CERT is not set - the connection is encrypted, but the " +
        "server certificate is not verified. Paste the Aiven CA to fix this.\n"
    );
  }

  console.log(`${fileName}: ${statements.length} statement${statements.length === 1 ? "" : "s"}\n`);

  for (const [index, statement] of statements.entries()) {
    const label = statement.replace(/\s+/g, " ").slice(0, 70);
    const position = `[${index + 1}/${statements.length}]`;
    if (DRY_RUN) {
      console.log(`${position} would run  ${label}`);
      continue;
    }
    try {
      const [result] = await connection.query(statement);
      const detail =
        result && "affectedRows" in result ? `affectedRows=${result.affectedRows}` : "ok";
      console.log(`${position} OK   ${label}  ${detail}`);
    } catch (error) {
      const failure = error as { code?: string; message: string };
      console.log(`${position} FAIL ${label}`);
      console.log(`      ${failure.code}: ${failure.message}`);
      console.log(
        `\nSTOPPED. Statements 1..${index} applied, ${index + 1}..${statements.length} not. ` +
          `MySQL DDL does not roll back - fix this statement and rerun from it.`
      );
      await connection.end();
      process.exit(1);
    }
  }

  await connection.end();
  console.log(DRY_RUN ? "\ndry run: nothing was changed" : "\napplied");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
