import "server-only";
import { normalizeCaCert } from "@/lib/db-ssl";
import mysql, {
  type Pool,
  type PoolConnection,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";

/**
 * The pool is kept on `globalThis`, not in a module variable.
 *
 * In development the server re-evaluates this module on every hot reload, and a
 * module-level `let` gives each reload a brand new pool while the previous one
 * keeps its five connections open against the database. A morning of editing
 * therefore ends in "Too many connections" from Aiven, whose limit is small,
 * and it looks like a query bug rather than what it is.
 *
 * `globalThis` survives module re-evaluation, so every reload finds the pool
 * that already exists. In production the module is evaluated once and this
 * behaves exactly as a module-level variable would.
 */
declare global {
  var __dtlMysqlPool: Pool | undefined;
}

/**
 * Aiven requires TLS either way; the question is whether we check who answered.
 *
 * With DATABASE_CA_CERT set we verify the server against Aiven's project CA,
 * so a machine that intercepted the connection cannot pass itself off as the
 * database. Without it we still encrypt, but accept whatever certificate is
 * offered - which is why the fallback says so out loud on every cold start.
 *
 * It falls back rather than refusing to start: a missing or fat-fingered
 * variable should cost us a security property, not take the club's booking site
 * offline mid-season.
 */
function tlsConfig(): { ca?: string; rejectUnauthorized: boolean } {
  const ca = normalizeCaCert(process.env.DATABASE_CA_CERT);
  if (ca) return { ca, rejectUnauthorized: true };
  console.warn(
    "DATABASE_CA_CERT is not set: the MySQL connection is encrypted but the " +
      "server certificate is not verified. Paste the Aiven CA to fix this."
  );
  return { rejectUnauthorized: false };
}

/**
 * Lazy connection pool for the shared PKLball+ Aiven MySQL database, where
 * Dare's booking model lives (the `dtl_*` tables). Lazy so builds succeed before
 * env keys exist, mirrors getSupabaseAdmin() in ./server.ts.
 *
 * `DATABASE_URL` is the Aiven connection string
 * (mysql://user:pass@host:port/defaultdb). The `?ssl-mode=REQUIRED` query param
 * that Aiven appends is not a valid mysql2 option, so we parse the URL by hand
 * and pass an explicit `ssl` config instead of handing mysql2 the raw URI.
 */
export function getMysql(): Pool {
  if (!globalThis.__dtlMysqlPool) {
    const raw = process.env.DATABASE_URL;
    if (!raw) {
      throw new Error(
        "MySQL is not configured: set DATABASE_URL (Aiven connection string)"
      );
    }
    const u = new URL(raw);
    globalThis.__dtlMysqlPool = mysql.createPool({
      host: u.hostname,
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ""),
      ssl: tlsConfig(),
      connectionLimit: 5,
      // DATE/TIME/TIMESTAMP come back as strings ('2026-09-01', '18:15:00'),
      // matching the ISO strings the app got from Supabase.
      dateStrings: true,
      timezone: "Z",
    });
  }
  return globalThis.__dtlMysqlPool;
}

/** Query returning all rows. */
export async function q<T = RowDataPacket>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const [rows] = await getMysql().query(sql, params);
  return rows as T[];
}

/** Query returning the first row, or null. */
export async function one<T = RowDataPacket>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows[0] ?? null;
}

/**
 * Runs `fn` on a single connection inside a transaction, rolling back if it
 * throws. Needed wherever a row lock has to survive across several statements -
 * the pool would otherwise hand each query a different connection, and
 * `SELECT ... FOR UPDATE` would guard nothing.
 */
export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const conn = await getMysql().getConnection();
  try {
    await conn.beginTransaction();
    const out = await fn(conn);
    await conn.commit();
    return out;
  } catch (e) {
    await conn.rollback().catch(() => {});
    throw e;
  } finally {
    conn.release();
  }
}

/** INSERT/UPDATE/DELETE returning the result header (insertId, affectedRows). */
export async function exec(
  sql: string,
  params: unknown[] = []
): Promise<ResultSetHeader> {
  const [res] = await getMysql().query(sql, params);
  return res as ResultSetHeader;
}
