import "server-only";
import mysql, {
  type Pool,
  type PoolConnection,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";

let pool: Pool | null = null;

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
  if (!pool) {
    const raw = process.env.DATABASE_URL;
    if (!raw) {
      throw new Error(
        "MySQL is not configured: set DATABASE_URL (Aiven connection string)"
      );
    }
    const u = new URL(raw);
    pool = mysql.createPool({
      host: u.hostname,
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ""),
      // Aiven requires TLS. rejectUnauthorized:false accepts their cert without
      // pinning the CA. Fine to launch; pin the Aiven CA later for stricter auth.
      ssl: { rejectUnauthorized: false },
      connectionLimit: 5,
      // DATE/TIME/TIMESTAMP come back as strings ('2026-09-01', '18:15:00'),
      // matching the ISO strings the app got from Supabase.
      dateStrings: true,
      timezone: "Z",
    });
  }
  return pool;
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
