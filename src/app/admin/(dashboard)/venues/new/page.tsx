import Link from "next/link";
import { ExtraNightsField } from "@/components/admin/ExtraNightsField";
import { listPrograms } from "@/lib/queries/venues";
import { SKILL_LEVELS } from "@/lib/db/types";
import { addVenue } from "../actions";

export const dynamic = "force-dynamic";

const WEEKDAYS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

export default async function NewVenuePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const programs = await listPrograms();

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";
  const hintCls = "block text-base text-ink/70 mt-1";

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl uppercase mb-6">Add a venue</h1>
      <p className="text-lg mb-6">
        A new gym, court or school night. Every night of the season is created for
        you from the weekday and the date range - cancel the ones the school takes
        back afterwards on the{" "}
        <Link href="/admin/calendar" className="underline font-bold">calendar</Link>.
      </p>
      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}

      <form action={addVenue} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="programSlug">Program</label>
            <select id="programSlug" name="programSlug" required className={inputCls}>
              {programs.map((p) => (
                <option key={p.slug} value={p.slug}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="status">Listing status</label>
            <select id="status" name="status" defaultValue="open" className={inputCls}>
              <option value="open">Open - taking registrations</option>
              <option value="full">Full - listed, closed to new players</option>
              <option value="training">Training Ground - coached block</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls} htmlFor="name">Venue name</label>
          <input id="name" name="name" required className={inputCls}
            placeholder="St. Gregory" />
          <span className={hintCls}>
            Exactly as players will look for it. School gyms need the school&apos;s own
            name, not the park beside it.
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="address">Address</label>
            <input id="address" name="address" required className={inputCls}
              placeholder="123 Bristol Rd. W., Mississauga" />
          </div>
          <div>
            <label className={labelCls} htmlFor="city">City</label>
            <input id="city" name="city" required className={inputCls}
              placeholder="Mississauga" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="entryNotes">Entry notes</label>
            <input id="entryNotes" name="entryNotes" className={inputCls}
              placeholder="Enter front door" />
          </div>
          <div>
            <label className={labelCls} htmlFor="courtNotes">Court notes</label>
            <input id="courtNotes" name="courtNotes" className={inputCls}
              placeholder="Gyms ABC; 4-6 courts" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelCls} htmlFor="weekday">Night of the week</label>
            <select id="weekday" name="weekday" required className={inputCls}>
              {WEEKDAYS.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="startTime">Start time</label>
            <input id="startTime" name="startTime" type="time" required className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="endTime">End time</label>
            <input id="endTime" name="endTime" type="time" required className={inputCls} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="seasonStart">First night on or after</label>
            <input id="seasonStart" name="seasonStart" type="date" required className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="seasonEnd">Last night on or before</label>
            <input id="seasonEnd" name="seasonEnd" type="date" required className={inputCls} />
            <span className={hintCls}>
              Every matching night between these two dates is created.
            </span>
          </div>
        </div>

        {/* Under the season range, because it is the exception to it: the range
            makes every Monday, and this is for the night that is not one. */}
        <div>
          <p className={labelCls}>Extra dates</p>
          <ExtraNightsField />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="capacity">Capacity per night</label>
            <input id="capacity" name="capacity" type="number" min={1} max={500}
              defaultValue={30} required className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="skillLevel">Skill band</label>
            <input id="skillLevel" name="skillLevel" list="skill-bands" className={inputCls}
              placeholder="2.0-3.5" />
            <datalist id="skill-bands">
              {SKILL_LEVELS.map((s) => <option key={s} value={s} />)}
            </datalist>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelCls} htmlFor="priceKind">Package sold</label>
            <select id="priceKind" name="priceKind" defaultValue="season" className={inputCls}>
              <option value="season">Full season</option>
              <option value="session">Winter session</option>
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="seasonDollars">Package price</label>
            <input id="seasonDollars" name="seasonDollars" required className={inputCls}
              inputMode="decimal" placeholder="220" />
            <span className={hintCls}>Before HST.</span>
          </div>
          <div>
            <label className={labelCls} htmlFor="dropinDollars">Drop-in price</label>
            <input id="dropinDollars" name="dropinDollars" className={inputCls}
              inputMode="decimal" placeholder="10" />
            <span className={hintCls}>Leave blank for a block sold whole.</span>
          </div>
        </div>

        <button className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
          Create venue
        </button>
      </form>

      <p className="text-base text-ink/70 mt-8">
        The map pin is not set here. A venue with no coordinates lists and sells
        normally; it simply does not appear on the court map until someone adds
        its latitude and longitude.
      </p>
    </div>
  );
}
