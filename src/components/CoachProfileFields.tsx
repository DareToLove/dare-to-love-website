import type { Coach } from "@/lib/db/types";

const dollars = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? "" : (cents / 100).toFixed(2);

/**
 * What a coach says about themselves: credentials, experience, who they
 * coach, rates, and when they can do it. One component for /coaches/apply
 * and the staff form, so the two never drift and staff can correct exactly
 * what the coach typed.
 */
export function CoachProfileFields({ inputCls, coach }: { inputCls: string; coach?: Partial<Coach> }) {
  const labelCls = "block font-bold text-lg mb-1";
  return (
    <>
      <div>
        <label htmlFor="credentials" className={labelCls}>Credentials</label>
        <input id="credentials" name="credentials" maxLength={500} defaultValue={coach?.credentials}
          placeholder="e.g. PCO Level 1, Pickleball Canada certified" className={`${inputCls} w-full`} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="yearsExperience" className={labelCls}>Years coaching</label>
          <input id="yearsExperience" name="yearsExperience" type="number" min={0} max={99}
            defaultValue={coach?.yearsExperience ?? ""} className={`${inputCls} w-full`} />
        </div>
        <div>
          <label htmlFor="levels" className={labelCls}>Levels you coach</label>
          <input id="levels" name="levels" maxLength={120} defaultValue={coach?.levels}
            placeholder="e.g. beginners to 3.5" className={`${inputCls} w-full`} />
        </div>
      </div>
      <fieldset>
        <legend className={labelCls}>Rates, per person before tax ($)</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="rateIndividual" className="block text-base">One to one</label>
            <input id="rateIndividual" name="rateIndividual" inputMode="decimal"
              defaultValue={dollars(coach?.rateIndividualCents)} className={`${inputCls} w-full`} />
          </div>
          <div>
            <label htmlFor="rateSmallGroup" className="block text-base">Small group (2-4)</label>
            <input id="rateSmallGroup" name="rateSmallGroup" inputMode="decimal"
              defaultValue={dollars(coach?.rateSmallGroupCents)} className={`${inputCls} w-full`} />
          </div>
          <div>
            <label htmlFor="rateLargeGroup" className="block text-base">Larger group (5+)</label>
            <input id="rateLargeGroup" name="rateLargeGroup" inputMode="decimal"
              defaultValue={dollars(coach?.rateLargeGroupCents)} className={`${inputCls} w-full`} />
          </div>
        </div>
      </fieldset>
      <div>
        <label htmlFor="availability" className={labelCls}>Where and when you can coach</label>
        <textarea id="availability" name="availability" rows={3} maxLength={1000}
          defaultValue={coach?.availability}
          placeholder="Courts, days and times - e.g. St. Julia Wednesdays 7-8 pm, Lorne Park Tuesdays before play"
          className="w-full border-2 border-ink px-3 py-2 text-lg" />
      </div>
    </>
  );
}
