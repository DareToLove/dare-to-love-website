import { q } from "@/lib/db/mysql";
import { listPromoCodes } from "@/lib/queries/promo-codes";
import { describePromo } from "@/lib/promo-code";
import { formatDateLong, todayToronto, torontoDateOf } from "@/lib/dates";
import { createPromo, togglePromo, updatePromoExpiry } from "./actions";
import { CopyButton } from "@/components/CopyButton";

export const dynamic = "force-dynamic";

export default async function PromosPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; made?: string; stem?: string; q?: string }>;
}) {
  const { error, made, stem, q: search } = await searchParams;
  const needle = (search ?? "").trim().toLowerCase();
  const promos = (await listPromoCodes()).filter(
    (p) =>
      !needle ||
      p.code.toLowerCase().includes(needle) ||
      (p.note ?? "").toLowerCase().includes(needle)
  );
  const programs = await q<{ id: string; name: string }>(
    `SELECT CAST(id AS CHAR) AS id, name FROM dtl_programs WHERE active = 1 ORDER BY name`
  );
  const today = todayToronto();

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Promo codes</h1>
      <p className="text-lg mb-6">
        A promo code takes money off a registration - a percentage or a flat amount. This is not
        the same as a <a className="underline" href="/admin/codes">drop-in code</a>, which is worth
        free nights. A booking can use one of each. Every booking that uses a promo burns one use,
        and a cancelled booking hands its use back.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}
      {made && (
        <p role="status" className="rounded-xl mb-6 border-2 border-ink bg-court p-4 text-lg">
          Made {made} promos starting <code>{stem}-</code>. They are at the top of the list.
        </p>
      )}

      <form action={createPromo} className="rounded-xl border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">New promo</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="code">Code</label>
            <input id="code" name="code" required placeholder="SPRING25" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="note">What it&rsquo;s for (optional)</label>
            <input id="note" name="note" placeholder="Spring newsletter" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="kind">Discount type</label>
            <select id="kind" name="kind" className={inputCls} defaultValue="percent">
              <option value="percent">Percentage off</option>
              <option value="amount">Dollars off</option>
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="value">Amount</label>
            <input id="value" name="value" type="number" min={1} step="0.01" defaultValue={10}
              required className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              A percentage (1&ndash;100), or dollars if you chose dollars off.
            </p>
          </div>
          <div>
            <label className={labelCls} htmlFor="totalUses">Total uses</label>
            <input id="totalUses" name="totalUses" type="number" min={1} defaultValue={50}
              className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="expiresAt">Expires (optional)</label>
            <input id="expiresAt" name="expiresAt" type="date" className={inputCls} />
            <p className="mt-1 text-base text-ink/70">Works through the end of this day.</p>
          </div>
          <div>
            <label className={labelCls} htmlFor="programId">Limit to a program (optional)</label>
            <select id="programId" name="programId" className={inputCls} defaultValue="">
              <option value="">Any program</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="minSpend">Minimum spend (optional)</label>
            <input id="minSpend" name="minSpend" type="number" min={0} step="0.01" defaultValue={0}
              className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              Stops a big dollar-off code being spent on a $10 drop-in.
            </p>
          </div>
          <div>
            <label className={labelCls} htmlFor="count">How many</label>
            <input id="count" name="count" type="number" min={1} max={100} defaultValue={1}
              className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              More than one makes a batch with these same settings: the code becomes the stem,
              each one ends in four extra characters.
            </p>
          </div>
        </div>
        <button type="submit"
          className="mt-4 min-h-12 rounded-xl border-2 border-ink bg-brand px-6 text-lg font-bold text-white">
          Create promo
        </button>
      </form>

      <h2 className="font-display text-2xl uppercase mb-4">All promos</h2>
      <form method="get" className="flex flex-wrap gap-3 mb-4">
        <input name="q" defaultValue={search ?? ""} placeholder="Search code or note"
          aria-label="Search promo codes"
          className="min-h-12 border-2 border-ink px-3 text-lg flex-1 min-w-60" />
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
          Search
        </button>
      </form>
      {promos.length === 0 ? (
        <p className="text-lg">{needle ? "No promo code matches." : "No promo codes yet."}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-lg">
            <thead>
              <tr className="border-b-2 border-ink text-left">
                <th className="py-2">Code</th>
                <th className="py-2">Worth</th>
                <th className="py-2">Uses left</th>
                <th className="py-2">Expires</th>
                <th className="py-2">Applies to</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => {
                const expired = Boolean(p.expires_at && p.expires_at < today);
                const spent = p.uses_remaining < 1;
                const created = torontoDateOf(p.created_at);
                return (
                  <tr key={p.id} tabIndex={0} className="reveal-row border-b border-ink/15 align-top">
                    <td className="py-2">
                      <strong>{p.code}</strong>
                      <CopyButton value={p.code} label="Copy code" className="mt-2" />
                      {p.note && <span className="block text-base text-ink/60">{p.note}</span>}
                      {created && (
                        <span className="block text-base text-ink/60">
                          Created {formatDateLong(created)}
                        </span>
                      )}
                    </td>
                    <td className="py-2">{describePromo(p)}</td>
                    <td className="py-2">
                      {p.uses_remaining} / {p.total_uses}
                      <span className="block text-base text-ink/60">{p.redemptions} used</span>
                    </td>
                    <td className="py-2">
                      {/* Editable in place: extending a code people already
                          hold beats issuing a second one, which would split
                          the record of who was covered. Empty means no expiry. */}
                      <form action={updatePromoExpiry} className="flex flex-wrap items-center gap-2">
                        <input type="hidden" name="promoId" value={p.id} />
                        <label className="sr-only" htmlFor={`exp-${p.id}`}>
                          Expiry date for {p.code}
                        </label>
                        <input id={`exp-${p.id}`} name="expiresAt" type="date"
                          defaultValue={p.expires_at ?? ""}
                          className="min-h-12 border-2 border-ink px-2 text-lg" />
                        <button className="min-h-12 px-3 border-2 border-ink font-bold hover:bg-court">
                          Save
                        </button>
                      </form>
                      {expired && <span className="block text-base text-brand">Expired</span>}
                      {spent && !expired && (
                        <span className="block text-base text-brand">Fully used</span>
                      )}
                    </td>
                    <td className="py-2">
                      {p.program_name ?? "Any program"}
                      {p.min_spend_cents > 0 && (
                        <span className="block text-base text-ink/60">
                          Min ${(p.min_spend_cents / 100).toFixed(2)}
                        </span>
                      )}
                    </td>
                    <td className="py-2">
                      <form action={togglePromo} className="reveal-actions">
                        <input type="hidden" name="promoId" value={p.id} />
                        <input type="hidden" name="active" value={p.active ? "0" : "1"} />
                        <button type="submit"
                          className="min-h-12 rounded-xl border-2 border-ink px-4 text-lg font-bold hover:bg-court">
                          {p.active ? "Turn off" : "Turn on"}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
