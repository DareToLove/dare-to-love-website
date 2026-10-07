import { todayToronto } from "@/lib/dates";
import { promotionIsLive } from "@/lib/promotions";
import { listPromotions } from "@/lib/queries/promotions";
import { addPromotion, togglePromotion } from "./actions";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  season: "a season bundle",
  session: "a session package",
  dropin: "a drop-in night",
};

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const promotions = await listPromotions();
  const today = todayToronto();

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2 leading-[1.05]">Code campaigns</h1>
      <p className="text-lg mb-6">
        A campaign hands a buyer codes to give away. Set it up once and every qualifying purchase
        mints its codes the moment it is paid &mdash; the buyer finds them on their account page,
        ready to pass on. Nobody has to issue codes by hand.
      </p>
      <p className="text-lg mb-6">
        The codes themselves are ordinary drop-in codes and are listed on{" "}
        <a href="/admin/codes" className="font-bold underline decoration-2 underline-offset-4">
          Drop-in codes
        </a>{" "}
        with everything else, so you can turn a single one off without touching the campaign.
      </p>

      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}

      <form action={addPromotion} className="rounded-xl border-2 border-ink p-4 mb-10">
        <h2 className="font-display text-2xl uppercase mb-4 leading-[1.05]">New campaign</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="name">Name</label>
            <input
              id="name"
              name="name"
              required
              placeholder="Bundler gift 2026"
              className={inputCls}
            />
            <p className="mt-1 text-base text-ink/70">
              Written onto every code it mints, so you can tell one campaign&rsquo;s codes from another later.
            </p>
          </div>

          <div>
            <label className={labelCls} htmlFor="triggerKind">Earned by buying</label>
            <select id="triggerKind" name="triggerKind" defaultValue="season" className={inputCls}>
              <option value="season">A season bundle</option>
              <option value="session">A session package</option>
              <option value="dropin">A drop-in night</option>
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="codesPerBuyer">Codes per buyer</label>
            <input
              id="codesPerBuyer"
              name="codesPerBuyer"
              type="number"
              min={1}
              max={50}
              defaultValue={5}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="freeNights">Free nights per code</label>
            <input
              id="freeNights"
              name="freeNights"
              type="number"
              min={1}
              max={20}
              defaultValue={1}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="usesPerCode">Uses per code</label>
            <input
              id="usesPerCode"
              name="usesPerCode"
              type="number"
              min={1}
              max={20}
              defaultValue={1}
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls} htmlFor="startsAt">Campaign starts (optional)</label>
            <input id="startsAt" name="startsAt" type="date" className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="endsAt">Campaign ends (optional)</label>
            <input id="endsAt" name="endsAt" type="date" className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls} htmlFor="codesExpireAt">Codes expire (optional)</label>
            <input id="codesExpireAt" name="codesExpireAt" type="date" className={inputCls} />
            <p className="mt-1 text-base text-ink/70">
              Stamped on every code this mints. Leave it blank and the codes never expire.
            </p>
          </div>
        </div>

        <label className="mt-4 flex items-start gap-3 text-lg">
          <input type="checkbox" name="newPlayersOnly" defaultChecked className="mt-1 h-6 w-6" />
          <span>
            <strong>New players only.</strong> Only somebody the club has never registered can use
            the codes, checked by email and by name. This is what makes it a gift that brings
            someone new in rather than five free nights for the buyer.
          </span>
        </label>

        <button className="mt-4 min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
          Create promotion
        </button>
      </form>

      <h2 className="font-display text-2xl uppercase mb-4 leading-[1.05]">
        All campaigns ({promotions.length})
      </h2>
      <ul className="space-y-4">
        {promotions.map((p) => {
          const live = promotionIsLive(p, today);
          return (
            <li
              key={p.id}
              tabIndex={0}
              className={`rounded-xl reveal-row border-2 p-4 ${live ? "border-ink" : "border-ink/40 bg-court/40"}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-xl">{p.name}</strong>
                <span className={`font-bold ${live ? "text-go" : "text-ink/60"}`}>
                  {!p.active
                    ? "Off"
                    : p.ends_at && today > p.ends_at
                      ? `Ended ${p.ends_at}`
                      : p.codes_expire_at && today > p.codes_expire_at
                        ? `Codes expired ${p.codes_expire_at}`
                      : p.starts_at && today < p.starts_at
                        ? `Starts ${p.starts_at}`
                        : "Running"}
                </span>
              </div>

              <p className="text-lg mt-1">
                Buy {KIND_LABEL[p.trigger_kind] ?? p.trigger_kind} &rarr; get{" "}
                <strong>{p.codes_per_buyer}</strong> code{p.codes_per_buyer === 1 ? "" : "s"}, each
                worth {p.free_nights} free night{p.free_nights === 1 ? "" : "s"}
                {p.uses_per_code > 1 && `, usable ${p.uses_per_code} times`}
                {p.new_players_only && " · new players only"}
                {p.codes_expire_at && ` · codes expire ${p.codes_expire_at}`}
              </p>

              <p className="text-lg mt-1 tabular-nums">
                <strong>{p.codes_minted}</strong> minted · <strong>{p.codes_redeemed}</strong>{" "}
                redeemed
              </p>

              <form action={togglePromotion} className="reveal-actions mt-3">
                <input type="hidden" name="promotionId" value={p.id} />
                <input type="hidden" name="active" value={p.active ? "0" : "1"} />
                <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                  {p.active ? "Turn off" : "Turn back on"}
                </button>
              </form>
              {p.active && (
                <p className="mt-2 text-base text-ink/70">
                  Turning it off stops new codes being minted. Codes already handed out keep working.
                </p>
              )}
            </li>
          );
        })}
        {promotions.length === 0 && (
          <li className="text-lg">
            No campaigns yet. The first one is likely the bundler gift: buy a season bundle, get 5
            codes for new players, expiring Sept 30.
          </li>
        )}
      </ul>
    </div>
  );
}
