import Link from "next/link";
import { q } from "@/lib/db/mysql";
import { RowActions } from "@/components/RowActions";
import { formatTimestampToronto, torontoDayBoundaryUtc } from "@/lib/dates";
import { priceBreakdownForMethod } from "@/lib/tax";
import { AGE_BRACKETS } from "@/lib/db/types";
import { CANADIAN_REGIONS, COUNTRIES } from "@/lib/region";
import { consentOutstandingCounts } from "@/lib/queries/registrations";
import { sendConsentRequests } from "./actions";
import { CopyButton } from "@/components/CopyButton";
import { memberHref } from "@/lib/member-key";

export const dynamic = "force-dynamic";

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    session?: string;
    from?: string;
    to?: string;
    sort?: string;
    waiver?: string;
    bracket?: string;
    city?: string;
    region?: string;
    country?: string;
    consent?: string;
    remaining?: string;
    promo?: string;
    name?: string;
    adjusted?: string;
    adjustmentError?: string;
  }>;
}) {
  const {
    q: search, status, session, from, to, sort, waiver, bracket, city, region, country,
    consent, remaining, promo, name: promoName, adjusted, adjustmentError,
  } = await searchParams;
  const oldestFirst = sort === "oldest";

  const sessions = await q<{ id: string; location_name: string }>(
    `SELECT CAST(s.id AS CHAR) AS id, l.name AS location_name
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      ORDER BY s.weekday`
  );

  let sql = `SELECT CAST(r.id AS CHAR) AS id, r.firstName AS first_name, r.lastName AS last_name,
                    r.email, r.phone, r.amountCents AS amount_cents, r.status,
                    r.paymentMethod AS payment_method, r.etransferRef AS etransfer_ref,
                    r.createdAt AS created_at,
                    r.deletedAt AS deleted_at, r.refundedAt AS refunded_at,
                    DATE_FORMAT(r.refundGivenOn, '%Y-%m-%d') AS refund_given_on,
                    r.refundAmountCents AS refund_amount_cents, r.refundReference AS refund_reference,
                    r.waiverAcceptedAt AS waiver_accepted_at,
                    r.city, r.region, r.country,
                    l.name AS location_name,
                    -- The program in front, so a pickleball drop-in and a
                    -- basketball one read differently (Mary, 2026-10-16).
                    CONCAT(p.name, ' · ', COALESCE(r.packageLabel, po.label)) AS package_label,
                    po.kind AS price_kind,
                    pc.code AS promo_code,
                    -- The drop-in code, and the court it was made for when it
                    -- was made for one, so staff can spot a code used at the
                    -- wrong location. A subquery rather than a join so a row
                    -- can never repeat. Gone after a cancellation, which hands
                    -- the use back.
                    (SELECT GROUP_CONCAT(
                              CONCAT(dc.code, IF(dl.name IS NULL, '', CONCAT(' (for ', dl.name, ')')))
                              SEPARATOR ', ')
                       FROM dtl_dropin_code_redemptions dr
                       JOIN dtl_dropin_codes dc ON dc.id = dr.codeId
                       LEFT JOIN dtl_sessions ds ON ds.id = dc.sessionId
                       LEFT JOIN dtl_locations dl ON dl.id = ds.locationId
                      WHERE dr.registrationId = r.id) AS dropin_code
               FROM dtl_registrations r
               JOIN dtl_sessions s ON s.id = r.sessionId
               JOIN dtl_locations l ON l.id = s.locationId
               JOIN dtl_price_options po ON po.id = r.priceOptionId
               JOIN dtl_programs p ON p.id = s.programId
               LEFT JOIN dtl_promo_redemptions pr ON pr.registrationId = r.id
               LEFT JOIN dtl_promo_codes pc ON pc.id = pr.promoId
              WHERE r.deletedAt IS ${status === "deleted" ? "NOT " : ""}NULL`;
  const params: unknown[] = [];
  if (status && ["pending_payment", "paid", "cancelled"].includes(status)) {
    sql += ` AND r.status = ?`;
    params.push(status);
  }
  if (status === "refunded") sql += ` AND r.refundedAt IS NOT NULL`;
  if (session) {
    sql += ` AND r.sessionId = ?`;
    params.push(session);
  }
  // Media consent is mandatory, so the people with none on file are a list
  // staff have to be able to pull and work through.
  if (waiver === "missing") {
    sql += ` AND r.waiverAcceptedAt IS NULL AND r.status <> 'cancelled'`;
  }
  if (bracket && AGE_BRACKETS.some((b) => b.value === bracket)) {
    sql += ` AND r.ageBracket = ?`;
    params.push(bracket);
  }
  if (city) {
    // Loose: the city is typed by the player, so "Mississauga" and
    // "mississauga, ON" are the same place and both belong in the segment.
    sql += ` AND r.city LIKE ?`;
    params.push(`%${city}%`);
  }
  // Exact, unlike the city: these come from a picker, so "ON" means Ontario
  // and nothing else, and a LIKE would fold ON into ONtario-shaped nonsense.
  if (region) {
    sql += ` AND r.region = ?`;
    params.push(region);
  }
  if (country) {
    sql += ` AND r.country = ?`;
    params.push(country);
  }
  if (search) {
    sql += ` AND (r.firstName LIKE ? OR r.lastName LIKE ? OR r.email LIKE ? OR r.etransferRef LIKE ?
              OR pc.code LIKE ?
              OR EXISTS (SELECT 1 FROM dtl_dropin_code_redemptions dr
                           JOIN dtl_dropin_codes dc ON dc.id = dr.codeId
                          WHERE dr.registrationId = r.id AND dc.code LIKE ?))`;
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like);
  }
  // Staff pick Toronto calendar days; createdAt is stored UTC.
  const fromUtc = from ? torontoDayBoundaryUtc(from, "start") : null;
  const toUtc = to ? torontoDayBoundaryUtc(to, "end") : null;
  if (fromUtc) {
    sql += ` AND r.createdAt >= ?`;
    params.push(fromUtc);
  }
  if (toUtc) {
    sql += ` AND r.createdAt <= ?`;
    params.push(toUtc);
  }
  sql += ` ORDER BY r.createdAt ${oldestFirst ? "ASC" : "DESC"} LIMIT 300`;

  const regs = await q<{
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    amount_cents: number;
    status: string;
    payment_method: string;
    etransfer_ref: string | null;
    promo_code: string | null;
    dropin_code: string | null;
    price_kind: string;
    created_at: string;
    deleted_at: string | null;
    refunded_at: string | null;
    refund_given_on: string | null;
    refund_amount_cents: number | null;
    refund_reference: string | null;
    waiver_accepted_at: string | null;
    location_name: string;
    package_label: string;
  }>(sql, params);

  // Two numbers, not one: how many owe a consent, and how many of those have
  // never been asked for it. The button sends to the never-asked first, so the
  // second number is the one that says how much work is genuinely left.
  const consentCounts = await consentOutstandingCounts();
  const missingWaiverCount = { c: consentCounts.total };

  const exportParams = new URLSearchParams();
  if (search) exportParams.set("q", search);
  if (status) exportParams.set("status", status);
  if (session) exportParams.set("session", session);
  if (from) exportParams.set("from", from);
  if (to) exportParams.set("to", to);
  if (oldestFirst) exportParams.set("sort", "oldest");
  if (waiver === "missing") exportParams.set("waiver", "missing");
  // Segment filters ride through to the CSV, so the download is whatever the
  // list on screen is showing rather than a second set of choices to get wrong.
  if (bracket) exportParams.set("bracket", bracket);
  if (city) exportParams.set("city", city);
  if (region) exportParams.set("region", region);
  if (country) exportParams.set("country", country);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="font-display text-3xl uppercase">Registrations</h1>
        <div className="flex gap-3">
          <Link href="/admin/registrations/new"
            className="rounded-lg min-h-12 inline-flex items-center px-5 border-2 border-ink bg-brand text-white font-bold text-lg">
            + Add person
          </Link>
          <a href={`/admin/registrations/export?${exportParams}`}
            className="rounded-lg min-h-12 inline-flex items-center px-5 border-2 border-ink font-bold text-lg hover:bg-court">
            Export CSV
          </a>
        </div>
      </div>

      {/* Nobody may play without media consent, so an outstanding count is worth
          saying out loud rather than leaving inside a filter nobody opens. */}
      {(missingWaiverCount?.c ?? 0) > 0 && waiver !== "missing" && (
        <p className="rounded-xl border-2 border-ink bg-sun/40 px-4 py-3 mb-6 text-lg">
          <strong>{missingWaiverCount?.c}</strong>{" "}
          {missingWaiverCount?.c === 1 ? "registrant has" : "registrants have"} no waiver or
          media consent on file - imported rosters, mostly. They cannot play until they accept.{" "}
          <a href="?waiver=missing" className="font-bold underline">See who</a>
        </p>
      )}

      {/* The one thing that actually clears that list: send them the page where
          they can accept. Safe to run again - anybody who has accepted since
          is no longer on it. */}
      {(missingWaiverCount?.c ?? 0) > 0 && (
        <form action={sendConsentRequests} className="mb-6">
          <button type="submit" className="min-h-12 border-2 border-ink bg-sun px-5 text-lg font-bold">
            Email the consent request ({consentCounts.never_asked} never asked,{" "}
            {consentCounts.total} outstanding)
          </button>
          <p className="mt-1 text-base text-ink/70">
            A long list is sent over several presses, never-asked first. Pressing again continues
            it.
          </p>
        </form>
      )}

      {consent && (
        <p role="status" className="rounded-xl border-2 border-ink bg-court px-4 py-3 mb-6 text-lg font-bold">
          Consent request sent to {consent} {consent === "1" ? "person" : "people"}.
          {remaining && remaining !== "0"
            ? ` ${remaining} still to go - press the button again to continue.`
            : ""}
        </p>
      )}

      {adjustmentError && <p role="alert" className="rounded-xl bg-brand-tint/40 border-2 border-brand text-brand p-4 mb-6 text-lg">{adjustmentError}</p>}
      {adjusted && ["delete", "undelete", "refund"].includes(adjusted) && (
        <p role="status" className="rounded-xl border-2 border-ink bg-court p-4 mb-6 text-lg">
          {adjusted === "delete" ? "Registration deleted. Use the Deleted filter to recover it. No money was refunded."
            : adjusted === "undelete" ? "Entry recovered as Cancelled. No spot has been reserved."
            : "Refund recorded and booking cancelled. This records money already returned; it does not send a payment."}
        </p>
      )}
      {promo === "ok" && (
        <p role="status" className="rounded-xl border-2 border-ink bg-court px-4 py-3 mb-6 text-lg font-bold">
          Code applied to {promoName}. If it covered the whole amount, they are marked paid and
          their confirmation has gone out.
        </p>
      )}
      {promo && promo !== "ok" && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 border-2 border-brand text-brand px-4 py-3 mb-6 text-lg font-bold">
          {promo}
        </p>
      )}

      <form method="get" className="flex flex-wrap items-end gap-3 mb-6">
        <input name="q" defaultValue={search ?? ""} placeholder="Search name, email, ref or code"
          className="min-h-12 border-2 border-ink px-3 text-lg flex-1 min-w-60" />
        <select name="status" defaultValue={status ?? ""}
          className="min-h-12 border-2 border-ink px-3 text-lg">
          <option value="">Any status</option>
          <option value="pending_payment">Pending payment</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refund given</option>
          <option value="deleted">Deleted</option>
        </select>
        <select name="session" defaultValue={session ?? ""}
          className="min-h-12 border-2 border-ink px-3 text-lg">
          <option value="">All locations</option>
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.location_name}
            </option>
          ))}
        </select>
        {/* Rarely used filters fold away, and open by themselves when one of
            them is in use so a filtered list never hides why it is short. */}
        <details className="w-full order-last" open={Boolean(from || to || waiver || bracket || region || country || city)}>
          <summary className="min-h-12 cursor-pointer content-center text-lg font-bold underline underline-offset-4">
            More filters
          </summary>
          <div className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label className="block font-bold text-base mb-1" htmlFor="from">Registered from</label>
            <input type="date" id="from" name="from" defaultValue={from ?? ""}
              className="min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
          <div>
            <label className="block font-bold text-base mb-1" htmlFor="to">Registered to</label>
            <input type="date" id="to" name="to" defaultValue={to ?? ""}
              className="min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
          <select name="waiver" defaultValue={waiver ?? ""}
            className="min-h-12 border-2 border-ink px-3 text-lg">
            <option value="">Waiver: any</option>
            <option value="missing">Waiver: not on file</option>
          </select>
          {/* The segments Lillian asked for. They filter the list and ride
              through to the CSV, so a download is whatever is on screen. */}
          <select name="bracket" defaultValue={bracket ?? ""}
            className="min-h-12 border-2 border-ink px-3 text-lg">
            <option value="">Age: any</option>
            {AGE_BRACKETS.map((b) => (
              <option key={b.value} value={b.value}>Age: {b.label}</option>
            ))}
          </select>
          <select name="region" defaultValue={region ?? ""}
            className="min-h-12 border-2 border-ink px-3 text-lg">
            <option value="">Any province</option>
            {CANADIAN_REGIONS.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
          <select name="country" defaultValue={country ?? ""}
            className="min-h-12 border-2 border-ink px-3 text-lg">
            <option value="">Any country</option>
            {COUNTRIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <input name="city" defaultValue={city ?? ""} placeholder="City"
            aria-label="City"
            className="min-h-12 border-2 border-ink px-3 text-lg" />
          </div>
        </details>
        <select name="sort" defaultValue={oldestFirst ? "oldest" : "newest"}
          className="min-h-12 border-2 border-ink px-3 text-lg">
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">Filter</button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-lg">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="px-2 py-2">Person</th>
              <th className="px-2 py-2">Booking</th>
              <th className="px-2 py-2">Payment</th>
              <th className="px-2 py-2">Ref / code</th>
              <th className="px-2 py-2">Waiver</th>
              <th className="px-2 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {regs.map((r) => (
              <tr key={r.id} tabIndex={0} className="reveal-row border-b border-ink/15 align-top hover:bg-court/40">
                <td className="px-2 py-3">
                  <Link href={memberHref(r.email, `${r.first_name} ${r.last_name}`)}
                    className="font-bold underline underline-offset-4">
                    {r.first_name} {r.last_name}
                  </Link>
                  <span className="block text-base text-ink/70 break-all">{r.email}</span>
                  <span className="block text-base text-ink/70">{r.phone}</span>
                  <span className="block text-base text-ink/70">
                    {r.created_at ? formatTimestampToronto(r.created_at) : ""}
                  </span>
                </td>
                <td className="px-2 py-3">
                  <strong>{r.location_name}</strong>
                  <span className="block text-base">{r.package_label}</span>
                </td>
                <td className="px-2 py-3 whitespace-nowrap">
                  {/* The package alone is never what anyone was charged, so the
                      row shows the with-tax total and how it was reached. */}
                  <strong>{priceBreakdownForMethod(r.amount_cents, r.payment_method).total}</strong>
                  <span className="block text-base text-ink/70">
                    {priceBreakdownForMethod(r.amount_cents, r.payment_method).detail}
                  </span>
                  <span className="block mt-1">
                  {r.status === "paid" && <span className="text-go font-bold">Paid</span>}
                  {r.status === "pending_payment" && (
                    <span className="text-amber-700 font-bold">Pending ({r.payment_method})</span>
                  )}
                  {r.status === "cancelled" && <span className="text-ink/50">{r.deleted_at ? "Deleted" : "Cancelled"}</span>}
                  {r.refunded_at && (
                    <span className="block text-base font-bold">
                      Refund given: ${((r.refund_amount_cents ?? 0) / 100).toFixed(2)}
                      <span className="block font-normal">{r.refund_given_on} · {r.refund_reference}</span>
                    </span>
                  )}
                  </span>
                </td>
                <td className="px-2 py-3">
                  {r.etransfer_ref ? (
                    <div className="flex flex-col items-start gap-2">
                      <span className="whitespace-nowrap">{r.etransfer_ref}</span>
                      <CopyButton value={r.etransfer_ref} label="Copy ref" />
                    </div>
                  ) : (
                    "-"
                  )}
                  {/* Which promo the booking used, so staff can look up what it
                      was for. Kept after a cancellation (0054). */}
                  {r.promo_code && (
                    <span className="mt-2 block whitespace-nowrap text-base text-ink/70">
                      Code: {r.promo_code}
                    </span>
                  )}
                  {r.dropin_code && (
                    <span className="mt-2 block text-base text-ink/70">
                      Drop-in code: {r.dropin_code}
                    </span>
                  )}
                </td>
                <td className="px-2 py-3 whitespace-nowrap">
                  {r.waiver_accepted_at ? (
                    <span className="text-go font-bold">
                      On file
                      <span className="block text-base font-normal text-ink/70">
                        {formatTimestampToronto(r.waiver_accepted_at)}
                      </span>
                    </span>
                  ) : (
                    <span className="text-brand font-bold">Not on file</span>
                  )}
                </td>
                <td className="px-2 py-3">
                  <RowActions registrationId={r.id} status={r.status}
                    paymentMethod={r.payment_method}
                    amountCents={r.amount_cents} deleted={Boolean(r.deleted_at)} refunded={Boolean(r.refunded_at)}
                    canTakeDropinCode={r.price_kind === "dropin" && !r.dropin_code}
                    waiverOnFile={Boolean(r.waiver_accepted_at)}
                    name={`${r.first_name} ${r.last_name}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {regs.length === 0 && <p className="text-xl py-8">No registrations match.</p>}
      </div>
    </div>
  );
}
