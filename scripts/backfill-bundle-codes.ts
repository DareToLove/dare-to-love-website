/**
 * Mints the bundle codes a paid registration earned but never got, and sends
 * the confirmation again so they arrive.
 *
 * Written 2026-09-16, after the April pre-registrants redeemed their $250-off
 * codes: a booking that arrives already paid skipped grantPromoCodes() until
 * insertRegistration() learned to call it, so 27 people got a confirmation
 * with no gift codes in it. Idempotent - a registration that already holds a
 * grant is left alone, so it is safe to run twice.
 *
 * The app's query modules import Next's `server-only` guard, which does not
 * exist outside Next; scripts/tsconfig.scripts.json points it at a stub.
 *
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/backfill-bundle-codes.ts          # list only
 *   npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/backfill-bundle-codes.ts --send   # mint and email
 */
import { loadScriptEnv } from "./load-env";
loadScriptEnv();

async function main() {
  const { q, getMysql } = await import("../src/lib/db/mysql");
  const { grantPromoCodes } = await import("../src/lib/queries/promotions");
  const { getRegistrationById, sendRegistrationEmails } = await import(
    "../src/lib/queries/registrations"
  );
  const { torontoDateOf } = await import("../src/lib/dates");

  const send = process.argv.includes("--send");

  const rows = await q<{
    id: string; email: string; name: string; kind: "season" | "session" | "dropin"; created_at: string;
  }>(
    `SELECT CAST(r.id AS CHAR) AS id, r.email, r.createdAt AS created_at, CONCAT(r.firstName, ' ', r.lastName) AS name, po.kind
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       JOIN dtl_code_promotions cp ON cp.triggerKind = po.kind AND cp.active = 1
      WHERE r.status = 'paid'
        AND r.createdAt >= cp.startsAt
        AND (cp.endsAt IS NULL OR r.createdAt < cp.endsAt + INTERVAL 1 DAY)
        AND NOT EXISTS (SELECT 1 FROM dtl_promo_grants g WHERE g.registrationId = r.id)
      ORDER BY r.createdAt`
  );
  console.log(`${rows.length} paid booking(s) with no gift codes${send ? "" : " (dry run, pass --send)"}`);

  for (const row of rows) {
    const minted = send
      ? await grantPromoCodes({
          registrationId: row.id,
          email: row.email,
          purchasedKind: row.kind,
          // The day they bought, not today: they earned the codes while the
          // promotion ran, and a backfill run after it ends must still honour
          // that. Found 2026-09-24, when this ran the day after endsAt and
          // minted nothing.
          today: torontoDateOf(row.created_at) ?? "",
        })
      : [];
    let mailed = "";
    if (send && minted.length) {
      const reg = await getRegistrationById(row.id);
      if (reg) {
        await sendRegistrationEmails(reg, { notifyAdmin: false });
        mailed = " · emailed";
      }
    }
    console.log(`#${row.id} ${row.name} <${row.email}> ${row.kind}${send ? ` · ${minted.length} codes${mailed}` : ""}`);
  }

  await getMysql().end();
}
main();
