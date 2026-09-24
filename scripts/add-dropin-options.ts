/**
 * Gives pickleball sessions that sell only a season package the club's
 * standard $10 drop-in, the way every other pickleball court already has it.
 *
 * Written 2026-09-24 for St. Alphonsa (Tue) and Silver Creek PS (Mon), which
 * were added with a season price only (DATs item 38). Idempotent: a session
 * that already has a drop-in is left alone.
 *
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/add-dropin-options.ts          # list only
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/add-dropin-options.ts --apply  # insert
 */
import { loadScriptEnv } from "./load-env";
loadScriptEnv();

async function main() {
  const { q, exec, getMysql } = await import("../src/lib/db/mysql");
  const apply = process.argv.includes("--apply");

  const missing = await q<{ id: number; name: string }>(
    `SELECT s.id, l.name
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      WHERE p.slug = 'pickleball'
        AND NOT EXISTS (SELECT 1 FROM dtl_price_options po WHERE po.sessionId = s.id AND po.kind = 'dropin')
      ORDER BY l.name`
  );
  console.log(`${missing.length} pickleball session(s) with no drop-in${apply ? "" : " (dry run, pass --apply)"}`);
  for (const s of missing) {
    if (apply) {
      await exec(
        `INSERT INTO dtl_price_options (sessionId, kind, label, amountCents) VALUES (?, 'dropin', 'Drop-in', 1000)`,
        [s.id]
      );
    }
    console.log(`#${s.id} ${s.name}${apply ? " · added $10 drop-in" : ""}`);
  }
  await getMysql().end();
}
main();
