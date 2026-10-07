import { q } from "@/lib/db/mysql";
import { ageBracketBreakdown, revenueByLocation, seniorSplit } from "@/lib/queries/reports-pure";
import { AGE_BRACKETS } from "@/lib/db/types";
import { PrintButton } from "@/components/admin/PrintButton";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { totalWithHstCents } from "@/lib/tax";

export const dynamic = "force-dynamic";

/** Tallies values into a count, biggest first. */
function countBy(values: string[]): { label: string; n: number }[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()]
    .map(([label, n]) => ({ label, n }))
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
}

export default async function ReportsPage() {
  const rows = await q<{
    age_bracket: string;
    status: string;
    amount_cents: number;
    location: string;
    heard_about: string;
    city: string;
    dob: string | null;
  }>(
    `SELECT r.ageBracket AS age_bracket, r.status, r.amountCents AS amount_cents,
            l.name AS location, r.heardAbout AS heard_about, r.city,
            DATE_FORMAT(r.dob, '%Y-%m-%d') AS dob
       FROM dtl_registrations r
       JOIN dtl_sessions s ON s.id = r.sessionId
       JOIN dtl_locations l ON l.id = s.locationId`
  );

  const brackets = ageBracketBreakdown(rows);
  const revenue = revenueByLocation(rows);
  const sources = countBy(rows.map((r) => r.heard_about).filter(Boolean));
  // Registrations taken before the city question replaced the postal code have
  // no city at all, and are simply absent from this count rather than showing up
  // as a blank row.
  const areas = countBy(rows.map((r) => r.city.trim()).filter(Boolean));
  const totalActive = Object.values(brackets).reduce((a, b) => a + b, 0);
  const seniors = brackets["50-64"] + brackets["65plus"];
  const seniorPct = totalActive ? Math.round((seniors / totalActive) * 100) : 0;
  const split = seniorSplit(rows, todayToronto());

  return (
    <div className="max-w-3xl">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl uppercase">Reports</h1>
        <PrintButton />
      </div>
      {/* Paper copies get passed around without their context, so the printed
          sheet says what it is and when it was run. */}
      <p className="mb-8 hidden text-lg print:block">
        DARE to LOVE Sports Club · Registration report · {formatDateLong(todayToronto())}
      </p>

      <section className="mb-12">
        <h2 className="font-bold text-2xl mb-4">Who we serve</h2>
        <p className="rounded-xl text-2xl mb-6 border-2 border-go text-go font-bold p-4 inline-block">
          Seniors served (50+): {seniors} of {totalActive} ({seniorPct}%)
        </p>
        <ul className="space-y-3">
          {AGE_BRACKETS.map((b) => {
            const n = brackets[b.value];
            const pct = totalActive ? Math.round((n / totalActive) * 100) : 0;
            return (
              <li key={b.value} className="text-lg">
                <span className="inline-block w-24 font-bold">{b.label}</span>
                <span className="inline-block bg-brand h-5 align-middle mr-2"
                  style={{ width: `${Math.max(pct * 3, 2)}px` }} aria-hidden="true" />
                {n} ({pct}%)
              </li>
            );
          })}
        </ul>
        <p className="mt-6 text-lg">
          <strong>65+ in detail:</strong> 65–74: {split["65-74"]} · 75+: {split["75plus"]}
          {split.unknown > 0 && (
            <span className="text-ink/70">
              {" "}· {split.unknown} registered as 65+ with no birth date on file
            </span>
          )}
        </p>
      </section>

      <section>
        <h2 className="font-bold text-2xl mb-4">Revenue by location (paid only)</h2>
        <table className="w-full text-lg tabular-nums max-w-xl">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2">Location</th>
              {/* Both figures: the club books revenue before tax, but the
                  collected column is what actually came in. */}
              <th className="py-2 text-right">Before HST</th>
              <th className="py-2 text-right">Collected (with HST)</th>
            </tr>
          </thead>
          <tbody>
            {revenue.map((r) => (
              <tr key={r.location} className="border-b border-ink/15">
                <td className="py-2">{r.location}</td>
                <td className="py-2 text-right">${(r.totalCents / 100).toFixed(2)}</td>
                <td className="py-2 text-right">
                  ${(totalWithHstCents(r.totalCents) / 100).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {revenue.length === 0 && <p className="text-lg">No paid registrations yet.</p>}
      </section>

      <section className="mt-12">
        <h2 className="font-bold text-2xl mb-4">How people found us</h2>
        {sources.length === 0 ? (
          <p className="text-lg">Nobody has answered this yet - the field is optional.</p>
        ) : (
          <ul className="space-y-2">
            {sources.map((s) => (
              <li key={s.label} className="text-lg">
                <span className="font-bold">{s.n}</span> · {s.label}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="font-bold text-2xl mb-4">Where players travel from</h2>
        <p className="mb-3 text-lg text-ink/70">
          Grouped by the city people gave. Registrations taken before the form started
          asking for a city are not counted here.
        </p>
        {areas.length === 0 ? (
          <p className="text-lg">No cities given yet - the field is optional.</p>
        ) : (
          <ul className="space-y-2">
            {areas.map((a) => (
              <li key={a.label} className="text-lg">
                <span className="font-bold">{a.n}</span> · {a.label}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
