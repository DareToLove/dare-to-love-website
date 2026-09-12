import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSqlStrings, foreignTables, tablesReferenced } from "./sql-tables";

describe("tablesReferenced", () => {
  it("finds tables across FROM and JOIN, ignoring aliases", () => {
    const sql = `SELECT s.id FROM dtl_sessions s
                   JOIN dtl_locations l ON l.id = s.locationId
                   JOIN dtl_programs p ON p.id = s.programId`;

    expect(tablesReferenced(sql).map((t) => t.name)).toEqual([
      "dtl_sessions",
      "dtl_locations",
      "dtl_programs",
    ]);
  });

  it("finds write targets", () => {
    expect(tablesReferenced("INSERT INTO dtl_programs (slug) VALUES (?)").map((t) => t.name))
      .toEqual(["dtl_programs"]);
    expect(tablesReferenced("UPDATE dtl_registrations SET paid = 1").map((t) => t.name))
      .toEqual(["dtl_registrations"]);
    expect(tablesReferenced("DELETE FROM dtl_seat_holds WHERE id = ?").map((t) => t.name))
      .toEqual(["dtl_seat_holds"]);
    expect(tablesReferenced("CREATE TABLE IF NOT EXISTS dtl_rate_limits (id int)").map((t) => t.name))
      .toEqual(["dtl_rate_limits"]);
  });

  it("does not mistake a subquery for a table", () => {
    const sql = "SELECT * FROM (SELECT id FROM dtl_sessions) inner_query";

    expect(tablesReferenced(sql).map((t) => t.name)).toEqual(["dtl_sessions"]);
  });

  it("does not read table names out of string literals", () => {
    const sql = "SELECT 'select * from users' AS note FROM dtl_programs";

    expect(tablesReferenced(sql).map((t) => t.name)).toEqual(["dtl_programs"]);
  });

  it("marks an interpolated table name as dynamic", () => {
    const found = tablesReferenced("DELETE FROM ${table}");

    expect(found).toEqual([{ name: "${table}", dynamic: true }]);
  });

  it("does not read the column after ON DUPLICATE KEY UPDATE as a table", () => {
    const sql = `INSERT INTO dtl_programs (slug, name) VALUES (?,?)
                   ON DUPLICATE KEY UPDATE name = VALUES(name)`;

    expect(tablesReferenced(sql).map((t) => t.name)).toEqual(["dtl_programs"]);
  });

  it("does not read a column's ON UPDATE clause as a table", () => {
    // `ON UPDATE CURRENT_TIMESTAMP` is a column default and `ON UPDATE CASCADE`
    // is a foreign key rule. Neither is a write, and reading the word after
    // them as a table name refuses migrations 0007, 0019 and 0026 outright -
    // `npm run migrate --dry-run` on any of them stops before it connects.
    const sql = `CREATE TABLE IF NOT EXISTS dtl_night_rsvps (
                   updatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                   sessionDateId INT NOT NULL,
                   CONSTRAINT fk_dtl_rsvp_date FOREIGN KEY (sessionDateId)
                     REFERENCES dtl_session_dates(id) ON UPDATE CASCADE
                 )`;

    expect(tablesReferenced(sql).map((t) => t.name)).toEqual(["dtl_night_rsvps"]);
  });

  it("still finds a real UPDATE target", () => {
    // The clause above is stripped by name, so an ordinary write is untouched.
    expect(tablesReferenced("UPDATE dtl_session_access SET token = ?").map((t) => t.name))
      .toEqual(["dtl_session_access"]);
  });

  it("skips MySQL's own catalogs", () => {
    expect(tablesReferenced("SELECT * FROM information_schema.COLUMNS")).toEqual([]);
  });
});

describe("foreignTables", () => {
  it("flags a table belonging to the other app", () => {
    const sql = "SELECT email FROM users WHERE isVerified = 1";

    expect(foreignTables(sql).map((t) => t.name)).toEqual(["users"]);
  });

  it("passes a query that stays inside our own prefix", () => {
    expect(foreignTables("SELECT * FROM dtl_registrations")).toEqual([]);
  });
});

/**
 * The guard itself.
 *
 * This database is shared with PKLball+. We connect as the Aiven superuser, so
 * a query here can read or destroy that app's tables - `users` is its entire
 * sign-in - and nothing at the database level would stop it. Until each app has
 * its own MySQL user with grants scoped by prefix, this test is the boundary.
 *
 * If this fails, you have written SQL against a table this repo does not own.
 * That is almost certainly a mistake. If it genuinely is not, add the name to
 * the allowlist below with a comment saying why.
 */
describe("this repo only touches its own tables", () => {
  const ROOT = path.resolve(__dirname, "../..");
  const SCANNED = ["src", "scripts"];
  const SKIP_DIRS = new Set(["node_modules", ".next", "dist", ".git", "test-results"]);

  /** Tables outside the `dtl_` prefix that this repo may name. Empty on purpose. */
  const ALLOWED_FOREIGN_TABLES = new Set<string>([]);

  /**
   * Interpolated table names that have been read and confirmed safe. seed.ts
   * loops a hardcoded list of `dtl_*` tables, so the placeholder can never
   * resolve to one of PKLball+'s.
   */
  const ALLOWED_DYNAMIC = new Map<string, string>([
    ["scripts/seed.ts", "loops a literal array of dtl_ table names"],
  ]);

  function sourceFiles(dir: string): string[] {
    const entries: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() || (entry.isSymbolicLink() && statSync(full).isDirectory())) {
        entries.push(...sourceFiles(full));
      } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
        entries.push(full);
      }
    }
    return entries;
  }

  const files = SCANNED.flatMap((dir) => sourceFiles(path.join(ROOT, dir)));
  // Both assertions inspect the same source snapshot, avoiding a second read
  // and SQL extraction of every file during the boundary check.
  const sources = files.map((file) => ({
    relative: path.relative(ROOT, file).replace(/\\/g, "/"),
    statements: extractSqlStrings(readFileSync(file, "utf8")),
  }));

  it("scans a meaningful number of files", () => {
    // A broken walk would make every assertion below vacuously true.
    expect(files.length).toBeGreaterThan(50);
  });

  it("actually finds this repo's SQL and the tables in it", () => {
    // Likewise: if extraction silently stopped working, the guard below would
    // pass by finding nothing at all rather than by finding nothing wrong.
    const statements = sources.flatMap((source) => source.statements);
    const tables = new Set(statements.flatMap((sql) => tablesReferenced(sql).map((t) => t.name)));

    expect(statements.length).toBeGreaterThan(50);
    expect(tables).toContain("dtl_registrations");
    expect(tables).toContain("dtl_sessions");
  });

  it("names no table belonging to PKLball+", () => {
    const offences: string[] = [];

    for (const { relative, statements } of sources) {
      for (const table of statements.flatMap((sql) => foreignTables(sql))) {
        if (table.dynamic) {
          if (!ALLOWED_DYNAMIC.has(relative)) {
            offences.push(`${relative}: table name is built at runtime (${table.name})`);
          }
          continue;
        }
        if (ALLOWED_FOREIGN_TABLES.has(table.name)) continue;
        offences.push(`${relative}: references \`${table.name}\``);
      }
    }

    expect(offences).toEqual([]);
  });
});
