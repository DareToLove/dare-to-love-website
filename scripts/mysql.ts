/**
 * MySQL connector for CLI scripts (seed, create-user). Separate from
 * src/lib/db/mysql.ts because that module imports "server-only", which throws
 * outside a server-component/runtime context. Same Aiven connection string.
 */
import mysql, { type Pool, type RowDataPacket, type ResultSetHeader } from "mysql2/promise";

let pool: Pool | null = null;

export function scriptMysql(): Pool {
  if (!pool) {
    const raw = process.env.DATABASE_URL;
    if (!raw) {
      console.error("Missing DATABASE_URL (Aiven MySQL connection string) in .env.local / .env");
      process.exit(1);
    }
    const u = new URL(raw);
    pool = mysql.createPool({
      host: u.hostname,
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: u.pathname.replace(/^\//, ""),
      ssl: { rejectUnauthorized: false },
      connectionLimit: 5,
      dateStrings: true,
      timezone: "Z",
    });
  }
  return pool;
}

export async function sq<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await scriptMysql().query(sql, params);
  return rows as T[];
}

export async function sexec(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [res] = await scriptMysql().query(sql, params);
  return res as ResultSetHeader;
}
