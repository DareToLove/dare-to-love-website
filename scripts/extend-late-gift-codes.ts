/**
 * Gives the people whose gift codes arrived late more time, and emails them
 * the codes again with the new date.
 *
 * Written 2026-09-29 for the 26 registrations backfilled on 2026-09-24 (see
 * backfill-bundle-codes.ts): their codes expired Sep 30, a week after they got
 * them, and the club moved them to Oct 9. "Late" is a grant written more than a
 * day after its registration, so a normal same-day grant is never touched.
 * Only moves an expiry later, never earlier, so it is safe to run twice - the
 * second run finds nothing to change and sends nothing. --granted-since limits
 * it to one backfill run (the Sep 16 one had most of the month already).
 *
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/extend-late-gift-codes.ts 2026-10-09 --granted-since=2026-09-24          # list only
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/extend-late-gift-codes.ts 2026-10-09 --granted-since=2026-09-24 --send   # extend and email
 */
import { loadScriptEnv } from "./load-env";
loadScriptEnv();

async function main() {
  const { q, getMysql } = await import("../src/lib/db/mysql");
  const { getRegistrationById, sendRegistrationEmails } = await import(
    "../src/lib/queries/registrations"
  );

  const until = process.argv[2] ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) throw new Error("Pass the new expiry as YYYY-MM-DD");
  const send = process.argv.includes("--send");
  const since = process.argv.find((a) => a.startsWith("--granted-since="))?.split("=")[1] ?? "2000-01-01";

  const rows = await q<{ registration_id: string; name: string; email: string; codes: number }>(
    `SELECT CAST(r.id AS CHAR) AS registration_id, CONCAT(r.firstName, ' ', r.lastName) AS name,
            r.email, COUNT(*) AS codes
       FROM dtl_promo_grants g
       JOIN dtl_registrations r ON r.id = g.registrationId
       JOIN dtl_dropin_codes c ON c.id = g.codeId
      WHERE g.createdAt > r.createdAt + INTERVAL 1 DAY
        AND g.createdAt >= ?
        AND c.expiresAt IS NOT NULL AND c.expiresAt < ?
      GROUP BY r.id, r.firstName, r.lastName, r.email
      ORDER BY r.id`,
    [since, until]
  );
  console.log(`${rows.length} registration(s) with late codes expiring before ${until}${send ? "" : " (dry run, pass --send)"}`);

  for (const row of rows) {
    let mailed = "";
    if (send) {
      await q(
        `UPDATE dtl_dropin_codes c
           JOIN dtl_promo_grants g ON g.codeId = c.id
            SET c.expiresAt = ?
          WHERE g.registrationId = ? AND c.expiresAt < ?`,
        [until, row.registration_id, until]
      );
      const reg = await getRegistrationById(row.registration_id);
      if (reg) {
        await sendRegistrationEmails(reg, { notifyAdmin: false });
        mailed = " · emailed";
      }
    }
    console.log(`#${row.registration_id} ${row.name} <${row.email}> · ${row.codes} codes${send ? ` · now ${until}${mailed}` : ""}`);
  }

  await getMysql().end();
}
main();
