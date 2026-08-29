/**
 * Table names referenced by a SQL statement.
 *
 * This site's database is shared with PKLball+ (pkl-court-connect): one Aiven
 * `defaultdb` holding both apps' tables. We own every `dtl_*` table; PKLball+
 * owns ~80 unprefixed ones, including `users`, which is its entire sign-in.
 * Both apps connect as the same superuser, so nothing at the database level
 * stops a query here from reading or wrecking a table over there.
 *
 * `src/lib/sql-tables.test.ts` uses this to hold the line in code instead: every
 * table this repo names must be one of ours.
 */

/**
 * Positions where a table name can follow. `INTO` alone covers INSERT INTO and
 * REPLACE INTO; `UPDATE` and `TRUNCATE` take a table directly.
 */
const TABLE_POSITION =
  /\b(?:FROM|JOIN|INTO|UPDATE|TRUNCATE(?:\s+TABLE)?|(?:CREATE|ALTER|DROP)\s+TABLE(?:\s+IF\s+(?:NOT\s+)?EXISTS)?)\s+/gi;

/** A bare or backtick-quoted identifier, optionally schema-qualified. */
const IDENTIFIER = /^`?([A-Za-z_][A-Za-z0-9_$]*)`?(?:\s*\.\s*`?([A-Za-z0-9_$]+)`?)?/;

/**
 * Names that follow a table position but are not tables of ours to check:
 * MySQL's own catalogs, and the placeholder in a DELETE over a literal list.
 */
const NOT_A_TABLE = new Set(["information_schema", "performance_schema", "mysql", "sys", "dual"]);

export type TableReference = {
  name: string;
  /** True when the name came from a `${...}` interpolation rather than literal SQL. */
  dynamic: boolean;
};

/** Strips string literals and comments so their contents cannot look like SQL. */
function stripNoise(sql: string): string {
  return (
    sql
      .replace(/--[^\n]*/g, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/'(?:[^'\\]|\\.|'')*'/g, "''")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      // The UPDATE in `ON DUPLICATE KEY UPDATE` is followed by column
      // assignments, not by a table. Removed so it is not read as a position.
      .replace(/\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/gi, " ")
      // Likewise the UPDATE in a column's `ON UPDATE CURRENT_TIMESTAMP` default
      // and in a foreign key's `ON UPDATE CASCADE`. Both are followed by a
      // keyword, and reading it as a table name refuses ordinary DDL: every
      // migration here with an auto-updating timestamp was rejected by the
      // guard in scripts/apply-migration.ts before it could even connect.
      //
      // Listed by keyword rather than stripping `ON UPDATE` wholesale, so a
      // statement that really does write to a table cannot hide behind it.
      .replace(
        /\bON\s+UPDATE\s+(?:CURRENT_TIMESTAMP(?:\s*\(\s*\d+\s*\))?|CASCADE|RESTRICT|NO\s+ACTION|SET\s+NULL|SET\s+DEFAULT)\b/gi,
        " "
      )
  );
}

/**
 * Every table named in `sql`. Subqueries (`FROM (SELECT ...`) yield nothing at
 * that position - the tables inside them are found by the same scan. A template
 * placeholder is reported as `dynamic`, because what it resolves to cannot be
 * read from the source.
 */
export function tablesReferenced(sql: string): TableReference[] {
  const cleaned = stripNoise(sql);
  const found: TableReference[] = [];

  for (const match of cleaned.matchAll(TABLE_POSITION)) {
    const rest = cleaned.slice(match.index + match[0].length);

    // A `${...}` interpolation lands here as the literal characters.
    if (rest.startsWith("${")) {
      const end = rest.indexOf("}");
      found.push({ name: rest.slice(0, end + 1), dynamic: true });
      continue;
    }

    // Subquery or a parenthesised join - no table name of its own.
    if (rest.startsWith("(")) continue;

    const identifier = IDENTIFIER.exec(rest);
    if (!identifier) continue;

    // `schema.table` - take the table half.
    const name = identifier[2] ?? identifier[1];
    if (NOT_A_TABLE.has(identifier[1].toLowerCase())) continue;

    found.push({ name, dynamic: false });
  }

  return found;
}

/** Tables named in `sql` that are not this app's to touch. */
export function foreignTables(sql: string, prefix = "dtl_"): TableReference[] {
  return tablesReferenced(sql).filter((table) => !table.name.startsWith(prefix));
}

/** A string that opens with a SQL verb, rather than English that mentions one. */
const LOOKS_LIKE_SQL = /^\s*(?:WITH|SELECT|INSERT|REPLACE|UPDATE|DELETE|CREATE|ALTER|TRUNCATE|DROP)\b/i;

/**
 * The SQL inside a TypeScript source file.
 *
 * Scanning a whole `.tsx` file as if it were SQL finds a "table" after every
 * English "from" and "into" in a comment. Only template literals and quoted
 * strings that actually open with a SQL verb are returned.
 */
export function extractSqlStrings(source: string): string[] {
  const literals = [
    // `[\s\S]` rather than `.` with the `s` flag: this file is compiled to the
    // project's target, which predates dotAll.
    ...source.matchAll(/`(?:[^`\\]|\\[\s\S])*`/g),
    ...source.matchAll(/'(?:[^'\\\n]|\\.)*'/g),
    ...source.matchAll(/"(?:[^"\\\n]|\\.)*"/g),
  ];

  return literals
    .map((match) => match[0].slice(1, -1))
    .filter((text) => LOOKS_LIKE_SQL.test(text));
}
