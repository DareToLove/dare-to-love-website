import { getSupabaseAdmin } from "@/lib/db/server";
import { ageBracketBreakdown, revenueByLocation } from "@/lib/queries/reports-pure";
import { AGE_BRACKETS } from "@/lib/db/types";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const db = getSupabaseAdmin();
  const { data: regs } = await db
    .from("registrations")
    .select("age_bracket, status, amount_cents, sessions(locations(name))");

  const rows = (regs ?? []).map((r) => ({
    age_bracket: r.age_bracket,
    status: r.status,
    amount_cents: r.amount_cents,
    location:
      (r.sessions as unknown as { locations: { name: string } })?.locations?.name ?? "Unknown",
  }));

  const brackets = ageBracketBreakdown(rows);
  const revenue = revenueByLocation(rows);
  const totalActive = Object.values(brackets).reduce((a, b) => a + b, 0);
  const seniors = brackets["50-64"] + brackets["65plus"];
  const seniorPct = totalActive ? Math.round((seniors / totalActive) * 100) : 0;

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl uppercase mb-8">Reports</h1>

      <section className="mb-12">
        <h2 className="font-bold text-2xl mb-4">Who we serve</h2>
        <p className="text-2xl mb-6 border-2 border-go text-go font-bold p-4 inline-block">
          Seniors served (50+): {seniors} of {totalActive} — {seniorPct}%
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
      </section>

      <section>
        <h2 className="font-bold text-2xl mb-4">Revenue by location (paid only)</h2>
        <table className="w-full text-lg max-w-xl">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="py-2">Location</th>
              <th className="py-2 text-right">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {revenue.map((r) => (
              <tr key={r.location} className="border-b border-ink/15">
                <td className="py-2">{r.location}</td>
                <td className="py-2 text-right">${(r.totalCents / 100).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {revenue.length === 0 && <p className="text-lg">No paid registrations yet.</p>}
      </section>
    </div>
  );
}
