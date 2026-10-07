import { q } from "@/lib/db/mysql";
import { createManualRegistration } from "../actions";
import { AGE_BRACKETS, SKILL_LEVELS } from "@/lib/db/types";
import { formatSubtotalPlusHst } from "@/lib/tax";

export const dynamic = "force-dynamic";

export default async function NewRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const sessions = await q<{ id: string; location_name: string }>(
    `SELECT CAST(s.id AS CHAR) AS id, l.name AS location_name
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.active = 1 ORDER BY s.weekday`
  );
  const priceOptions = await q<{
    id: string;
    session_id: string;
    kind: string;
    label: string;
    amount_cents: number;
  }>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, kind, label,
            amountCents AS amount_cents
       FROM dtl_price_options`
  );

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-3xl uppercase mb-6">Add person</h1>
      <p className="text-lg mb-6">
        For phone or paper registrations. Waiver is noted as collected verbally.
      </p>
      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">{error}</p>
      )}
      <form action={createManualRegistration} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="firstName">First name</label>
            <input id="firstName" name="firstName" required className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="lastName">Last name</label>
            <input id="lastName" name="lastName" required className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="email">Email (optional)</label>
            <input id="email" name="email" type="email" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="phone">Phone</label>
            <input id="phone" name="phone" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="dob">Date of birth (optional)</label>
            <input id="dob" name="dob" type="date" className={inputCls} />
            <p className="text-base mt-1 text-ink/70">
              Sets the age group and the birthday greeting. Leave blank to pick a group by hand.
            </p>
          </div>
          <div>
            <label className={labelCls} htmlFor="ageBracket">Age group</label>
            <select id="ageBracket" name="ageBracket" className={inputCls}>
              {AGE_BRACKETS.map((b) => (
                <option key={b.value} value={b.value}>{b.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="skillLevel">Skill level</label>
            <select id="skillLevel" name="skillLevel" className={inputCls}>
              {SKILL_LEVELS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls} htmlFor="sessionId">Location</label>
          <select id="sessionId" name="sessionId" className={inputCls}>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.location_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className={labelCls} htmlFor="priceOptionId">Package</label>
          <select id="priceOptionId" name="priceOptionId" className={inputCls}>
            {sessions.flatMap((s) =>
              priceOptions
                .filter((p) => p.session_id === s.id && p.kind !== "dropin")
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {s.location_name}, {p.label} ({formatSubtotalPlusHst(p.amount_cents)})
                  </option>
                ))
            )}
          </select>
          <p className="text-base mt-1 text-ink/70">
            Package must belong to the chosen location.
          </p>
        </div>

        <label className="flex items-center gap-3 text-lg">
          <input type="checkbox" name="markPaid" className="h-6 w-6 accent-[#e22b2b]" defaultChecked />
          Payment already received, mark paid
        </label>

        <button className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
          Save registration
        </button>
      </form>
    </div>
  );
}
