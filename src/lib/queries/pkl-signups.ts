import "server-only";
import { q } from "@/lib/db/mysql";

/**
 * Who has taken up the free PKLball+ membership a DTL registration comes with.
 *
 * Read-only, and the only read of this table from here: `dtl_memberships`
 * belongs to PKLball+ despite its prefix (see AGENTS.md). PKLball+ writes a row
 * per address a DTL registration qualified, and fills `userId` once somebody
 * with that address signs up on pklballplus.com - so userId is the "they
 * registered over there" flag. Never write to it from this repo.
 */
export interface PklSignup {
  email: string;
  signed_up: boolean;
  granted_at: string;
  expires_at: string;
  name: string | null;
}

export async function listPklSignups(): Promise<PklSignup[]> {
  const rows = await q<Omit<PklSignup, "signed_up"> & { signed_up: number }>(
    `SELECT m.email, m.userId IS NOT NULL AS signed_up,
            DATE_FORMAT(m.grantedAt, '%Y-%m-%d') AS granted_at,
            DATE_FORMAT(m.expiresAt, '%Y-%m-%d') AS expires_at,
            (SELECT CONCAT(r.firstName, ' ', r.lastName) FROM dtl_registrations r
              WHERE r.email = m.email ORDER BY r.createdAt DESC LIMIT 1) AS name
       FROM dtl_memberships m
      WHERE m.revokedAt IS NULL
      ORDER BY m.userId IS NULL, m.grantedAt DESC`
  );
  return rows.map((r) => ({ ...r, signed_up: Boolean(r.signed_up) }));
}
