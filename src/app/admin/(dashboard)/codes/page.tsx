import { listDropinCodes } from "@/lib/queries/dropin-codes";
import { formatDateLong, todayToronto, torontoDateOf } from "@/lib/dates";
import { addDropinCodeUses, createDropinCode, setDropinCodeActive, setDropinCodeExpiry } from "./actions";
import { CopyButton } from "@/components/CopyButton";
import { MAX_CODE_NOTE } from "@/lib/dropin-code";

export const dynamic = "force-dynamic";

export default async function CodesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; made?: string; stem?: string; q?: string }>;
}) {
  const { error, made, stem, q: search } = await searchParams;
  const needle = (search ?? "").trim().toLowerCase();
  // Same three fields the promo search matches, plus the address a code was
  // issued to - which is how a pass handed to one player is found again.
  const codes = (await listDropinCodes()).filter(
    (c) =>
      !needle ||
      c.code.toLowerCase().includes(needle) ||
      (c.note ?? "").toLowerCase().includes(needle) ||
      (c.issued_to_email ?? "").toLowerCase().includes(needle)
  );
  const today = todayToronto();

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Drop-in codes</h1>
      <p className="text-lg mb-6">
        A code is worth free drop-in nights and works nowhere else. Every booking that uses one
        burns a single use, so a code with 20 uses covers 20 bookings. Birthday codes
        (<code>BDAY-…</code>) are created automatically, one per person, expire in 60 days, and only
        work for the address they were sent to. Codes you create here work for anyone.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}
      {made && (
        <p role="status" className="rounded-xl mb-6 border-2 border-ink bg-court p-4 text-lg">
          Made {made} codes starting <code>{stem}-</code>. They are at the top of the list.
        </p>
      )}

      <form action={createDropinCode} className="rounded-xl border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4">New code</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="code">Code</label>
            <input id="code" name="code" required placeholder="SUMMER26" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="note">What it&rsquo;s for (optional)</label>
            {/* Notes carry the whole story - who, which court, who approved - so
                they get a box that shows it, and a limit the browser enforces. */}
            <textarea id="note" name="note" rows={3} maxLength={MAX_CODE_NOTE}
              placeholder="Seniors fair handout" className={`${inputCls} py-2`} />
          </div>
          <div>
            <label className={labelCls} htmlFor="freeNights">Free nights per booking</label>
            <input id="freeNights" name="freeNights" type="number" min={1} defaultValue={1}
              className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="totalUses">Total uses</label>
            <input id="totalUses" name="totalUses" type="number" min={1} defaultValue={1}
              className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="expiresAt">Expires (optional)</label>
            <input id="expiresAt" name="expiresAt" type="date" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="issuedToEmail">Only for (email, optional)</label>
            <input id="issuedToEmail" name="issuedToEmail" type="email" placeholder="player@example.com"
              className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              Ties the code to one person: it works only on a registration with this address. For
              a 12-night pass or a comp for lost nights, set the uses to the nights and put their
              email here.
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
        <label className="mt-4 flex items-start gap-3 text-lg">
          <input type="checkbox" name="newPlayersOnly" className="mt-1 h-6 w-6" />
          <span>
            <strong>New players only.</strong> For the bundler gift codes: only somebody the club
            has never registered can use it, checked by email and by name. Someone turned away
            this way is told to get in touch, because two people can share a name.
          </span>
        </label>
        <button className="mt-4 min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
          Create code
        </button>
      </form>

      <h2 className="font-display text-2xl uppercase mb-4">All codes ({codes.length})</h2>
      <form method="get" className="flex flex-wrap gap-3 mb-4">
        <input name="q" defaultValue={search ?? ""} placeholder="Search code, note or email"
          aria-label="Search drop-in codes"
          className="min-h-12 border-2 border-ink px-3 text-lg flex-1 min-w-60" />
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
          Search
        </button>
      </form>
      <ul className="space-y-4">
        {codes.map((c) => {
          const expired = Boolean(c.expires_at && c.expires_at < today);
          const spent = c.uses_remaining < 1;
          const dead = !c.active || expired || spent;
          const created = torontoDateOf(c.created_at);
          return (
            <li key={c.id} tabIndex={0} className={`rounded-xl reveal-row border-2 p-4 ${dead ? "border-ink/40 bg-court/40" : "border-ink"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2">
                  <strong className="text-xl">{c.code}</strong>
                  <CopyButton value={c.code} label="Copy code" />
                </span>
                <span className={`font-bold ${dead ? "text-ink/60" : "text-go"}`}>
                  {!c.active
                    ? "Off"
                    : expired
                      ? `Expired ${c.expires_at}`
                      : spent
                        ? "Fully used"
                        : "Live"}
                </span>
              </div>
              <p className="text-lg mt-1">
                {c.free_nights} free night{c.free_nights === 1 ? "" : "s"} per booking ·{" "}
                <strong>{c.uses_remaining}</strong> of {c.total_uses} uses left · {c.redemptions}{" "}
                redeemed
                {c.expires_at && !expired && ` · expires ${c.expires_at}`}
                {c.new_players_only && " · new players only"}
              </p>
              {(c.note || c.issued_to_email) && (
                <p className="text-base mt-1 text-ink/70">
                  {[c.note, c.issued_to_email].filter(Boolean).join(" · ")}
                </p>
              )}
              {created && (
                <p className="text-base mt-1 text-ink/70">Created {formatDateLong(created)}</p>
              )}

              <div className="reveal-actions mt-3 flex flex-wrap items-end gap-2">
                <form action={setDropinCodeActive}>
                  <input type="hidden" name="codeId" value={c.id} />
                  <input type="hidden" name="active" value={c.active ? "0" : "1"} />
                  <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                    {c.active ? "Turn off" : "Turn back on"}
                  </button>
                </form>
                <form action={addDropinCodeUses} className="flex items-end gap-2">
                  <input type="hidden" name="codeId" value={c.id} />
                  <div>
                    <label className="block font-bold" htmlFor={`add-${c.id}`}>Add uses</label>
                    <input id={`add-${c.id}`} name="addUses" type="number" min={1} defaultValue={1}
                      className="min-h-12 w-24 border-2 border-ink px-2 text-lg" />
                  </div>
                  <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                    Add
                  </button>
                </form>
                <form action={setDropinCodeExpiry} className="flex items-end gap-2">
                  <input type="hidden" name="codeId" value={c.id} />
                  <div>
                    <label className="block font-bold" htmlFor={`exp-${c.id}`}>Expires</label>
                    <input id={`exp-${c.id}`} name="expiresAt" type="date" defaultValue={c.expires_at ?? ""}
                      className="min-h-12 border-2 border-ink px-2 text-lg" />
                  </div>
                  <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                    Save date
                  </button>
                </form>
              </div>
              <p className="reveal-actions mt-1 text-base text-ink/70">
                Leave the date empty and save to let this code run with no expiry.
              </p>
            </li>
          );
        })}
        {codes.length === 0 && (
          <li className="text-lg">{needle ? "No code matches." : "No codes yet."}</li>
        )}
      </ul>
    </div>
  );
}
