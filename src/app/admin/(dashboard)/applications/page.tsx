import { getDrafts } from "@/lib/queries/application-drafts";
import { discardDraft } from "./actions";
import {
  DRAFT_FIELD_COUNT,
  DRAFT_FIELD_LABELS,
  DRAFT_FIELD_ORDER,
  DRAFT_RANGES,
  DRAFT_RETENTION_DAYS,
  describeDraftFilter,
  hourLabel,
  matchesDraftFilter,
  parseDraftFilter,
  torontoParts,
  type DraftField,
} from "@/lib/application-drafts";
import type { ApplicationDraft } from "@/lib/db/types";

export const dynamic = "force-dynamic";

/** The draft columns, in form order, paired with their labels. */
const FIELD_KEYS: Record<DraftField, keyof ApplicationDraft> = {
  businessName: "business_name",
  serviceType: "service_type",
  contactName: "contact_name",
  email: "email",
  phone: "phone",
  website: "website",
  address: "address",
  serviceArea: "service_area",
  businessNumber: "business_number",
  description: "description",
};

export default async function UnfinishedApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; date?: string; hour?: string }>;
}) {
  const params = await searchParams;
  const filter = parseDraftFilter(params);
  const now = new Date();

  const all = await getDrafts();
  const drafts = all.filter((d) => matchesDraftFilter(d.updated_at, filter, now));

  const selectCls = "min-h-12 border-2 border-ink px-3 text-lg";

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Unfinished applications</h1>
      <p className="text-lg mb-6">
        Partner applications someone started at <strong>/partners/join</strong> and never
        sent. The row disappears the moment they finish, and anything older than{" "}
        {DRAFT_RETENTION_DAYS} days is deleted automatically. Passwords are never stored.
      </p>

      <form method="get" className="flex flex-wrap items-end gap-3 mb-6">
        <div>
          <label className="block font-bold text-lg mb-1" htmlFor="range">Time</label>
          <select id="range" name="range" defaultValue={filter.range} className={selectCls}>
            {DRAFT_RANGES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-lg mb-1" htmlFor="date">On date</label>
          <input id="date" type="date" name="date" defaultValue={filter.date ?? ""} className={selectCls} />
        </div>
        <div>
          <label className="block font-bold text-lg mb-1" htmlFor="hour">Hour</label>
          <select id="hour" name="hour" defaultValue={filter.hour === null ? "" : String(filter.hour)} className={selectCls}>
            <option value="">Any hour</option>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>{hourLabel(h)}</option>
            ))}
          </select>
        </div>
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
          Apply
        </button>
        <a href="/admin/applications" className="min-h-12 content-center text-lg underline underline-offset-4">
          Reset
        </a>
      </form>

      <p className="text-lg font-bold mb-4">
        {describeDraftFilter(filter)} · {drafts.length}{" "}
        {drafts.length === 1 ? "application" : "applications"}
        {drafts.length !== all.length && <span className="font-normal"> (of {all.length} kept)</span>}
      </p>

      <ul className="space-y-4">
        {drafts.map((draft) => {
          const started = torontoParts(draft.created_at);
          const stopped = torontoParts(draft.updated_at);
          const filled = DRAFT_FIELD_ORDER.filter((f) => draft[FIELD_KEYS[f]]);

          return (
            <li key={draft.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-lg">
                  {draft.business_name ?? <span className="text-ink/60">No business name yet</span>}
                </strong>
                <span className="text-lg">
                  {filled.length} / {DRAFT_FIELD_COUNT} fields
                </span>
              </div>
              <p className="text-base mt-1 text-ink/70">
                Last typed {stopped.label}
                {started.label !== stopped.label && <> · started {started.label}</>}
              </p>

              <dl className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-[12rem_1fr]">
                {filled.map((field) => (
                  <div key={field} className="contents">
                    <dt className="text-base font-bold">{DRAFT_FIELD_LABELS[field]}</dt>
                    <dd className="text-base break-words">{draft[FIELD_KEYS[field]]}</dd>
                  </div>
                ))}
              </dl>

              <form action={discardDraft} className="reveal-actions mt-3">
                <input type="hidden" name="draftId" value={draft.id} />
                <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
                  Delete
                </button>
              </form>
            </li>
          );
        })}
        {drafts.length === 0 && (
          <li className="text-lg">
            {all.length === 0
              ? "No unfinished applications. Everyone who started one finished it."
              : "Nothing in this time range. Widen the filter to see the rest."}
          </li>
        )}
      </ul>
    </div>
  );
}
