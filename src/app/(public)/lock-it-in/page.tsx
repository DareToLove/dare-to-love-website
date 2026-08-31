// ─── SIDELINED 2026-08-19 ───────────────────────────────────────────────────
// The 48-hour "Lock It In!" special ended Saturday, August 15 2026 at 11:00 am,
// so this route now returns notFound() (see the default export at the bottom).
//
// Nothing here is deleted. The rates, the copy and the access-code gate are the
// club's, transcribed from their material, and the next camp push will most
// likely reuse them rather than start over. The live component is preserved
// below as `LockItInPageSidelined`.
//
// To bring it back:
//   1. Delete the notFound() default export at the bottom of this file.
//   2. Rename `LockItInPageSidelined` back to `LockItInPage` and make it the
//      default export again.
//   3. Update DEADLINE_LABEL below and the window dates in lib/camp-2027.ts.
//
// Related files carrying the same notice: components/LockInCountdown.tsx,
// lib/camp-2027.ts, lib/camp-access.ts. Their tests still run and still pass -
// the promo stays provably intact for whenever it is switched back on.
// ────────────────────────────────────────────────────────────────────────────

import type { Metadata } from "next";
import { CLUB_EMAIL } from "@/lib/club";
import { notFound } from "next/navigation";
import { Button } from "@/components/Button";
import { LockInCountdown } from "@/components/LockInCountdown";
import { PageHero } from "@/components/PageHero";
import {
  BADGE_LABELS,
  CAMP_PACKAGES,
  EARLY_DROPOFF,
  bestSavingsTotalCents,
  campPricing,
  formatDollars,
  formatMoney,
  isLockInOpen,
  type CampPackage,
} from "@/lib/camp-2027";
import { isValidAccessCode, lockInCode } from "@/lib/camp-access";
import { totalWithHstCents } from "@/lib/tax";

export const metadata: Metadata = {
  title: "Lock It In! 2027 Camp Rates | DARE to LOVE Sports Club",
  description:
    "Returning DARE to LOVE campers: lock in 2027 summer camp rates before 11:00 am on Saturday, August 15, 2026.",
  // Unlisted: the offer is for returning St. Raymond families and reaches them
  // through a shared link, not through search or the site's navigation.
  robots: { index: false, follow: false },
};

// The page reads the clock to decide whether the window is still open, so it
// must not be cached across the deadline.
export const dynamic = "force-dynamic";

const DEADLINE_LABEL = "Saturday, August 15, 2026 at 11:00 am";


const INCLUDED = [
  "Structured daily camp programming from 9:00 am through your selected end time",
  "Sports, games, STEAM, leadership and character-development activities",
  "Weekly themes and special activities",
  "Qualified adult coaches and youth leadership support",
  "Indoor and outdoor plans as appropriate to weather and facility availability",
  "Optional trips for eligible ages at additional cost",
];

const WHY_FAMILIES = [
  "Safe, structured, full-day programming",
  "Positive character development built into activities",
  "Sports + STEAM + leadership",
  "Structured camper-to-coach ratios",
  "Weekly themes, special events and optional trips",
  "Caring coaches and youth leaders",
  "Multi-week value for families planning ahead",
];

const POLICY: { heading: string; body: string }[] = [
  {
    heading: "48-hour Lock It In! special",
    body: `The special returning-camper rate is available only during the stated promotional period. The rate is guaranteed only when payment to ${CLUB_EMAIL} is received before the deadline (${DEADLINE_LABEL}).`,
  },
  {
    heading: "Cancellation by May 31, 2027",
    body: "A parent or guardian may cancel on or before May 31, 2027 and receive a refund of amounts paid, less a $50 administration fee plus applicable tax.",
  },
  {
    heading: "Cancellation before camp begins",
    body: "A cancellation received 21 days or more before the child's scheduled first day will receive a refund of amounts paid, less a $50 administration fee plus applicable tax. Cancellations received fewer than 21 days before the scheduled first day are generally non-refundable, except where required by applicable law or otherwise approved by DARE to LOVE.",
  },
  {
    heading: "Cancellation after camp starts",
    body: "A bundle is purchased as a package. A family may not convert a discounted bundle into a discounted weekly rate simply by withdrawing after camp begins. Where DARE to LOVE approves a post-start refund, the amount will be calculated using the applicable regular weekly rate and extended-hour fee for the weeks already used, less amounts already paid. If the amount used equals or exceeds the amount paid, no refund will be owing.",
  },
  {
    heading: "Facility availability and the six-week program",
    body: "The six-week rate is based on DARE to LOVE obtaining the required facility booking. If only five weeks can be provided, a six-week registrant will receive the difference between the applicable six-week and five-week package for the same daily hours. Example: $1,190 six-week 9:00 am–4:55 pm package less $1,095 five-week package = $95 plus applicable tax refund.",
  },
  {
    heading: "Changes to location, schedule or programming",
    body: "DARE to LOVE may make reasonable changes to location, daily schedule, activities, staffing structure or programming when required by facility availability, permits, weather, staffing, safety, operational requirements or circumstances beyond its reasonable control. Reasonable notice will be provided where practicable.",
  },
  {
    heading: "Camper safety and ability to accommodate needs",
    body: "DARE to LOVE is committed to an inclusive and supportive environment and will make reasonable efforts to understand and support each camper's needs within the resources, staffing, facilities and program structure available. Registration does not guarantee that DARE to LOVE can provide every level or type of individualized support a camper may require.",
  },
  {
    heading: "Removal for safety or lack of resources",
    body: "Where DARE to LOVE reasonably determines that a camper's participation presents a safety concern that cannot reasonably be managed within the available camp environment, or that the camper requires supervision, staffing, qualified personnel, medical support or individualized assistance that DARE to LOVE does not have the resources to provide at that time, DARE to LOVE may require the camper to discontinue participation. Where reasonably practicable, DARE to LOVE will first discuss the concern with the parent or guardian and consider whether reasonable adjustments or alternative arrangements can safely address it.",
  },
  {
    heading: "Refund following a DARE to LOVE-initiated removal",
    body: "If DARE to LOVE requires a camper to withdraw because the program cannot safely or reasonably accommodate the camper's needs, DARE to LOVE will refund the unused portion of camp fees paid for future weeks, subject to the amounts properly attributable to services already provided as set out under “Cancellation after camp starts” above. No administration fee will be charged on a refund resulting from a DARE to LOVE-initiated removal.",
  },
  {
    heading: "Parent and guardian disclosure",
    body: "Parents and guardians are responsible for providing complete and accurate information about their child's needs, behaviour, allergies, medical considerations, communication needs, support requirements and other information reasonably necessary for safe participation.",
  },
  {
    heading: "Behaviour and immediate safety",
    body: "DARE to LOVE may require immediate removal from the program where reasonably necessary to protect the safety of the camper, other campers, staff, volunteers or the public.",
  },
  {
    heading: "Applicable law",
    body: "Nothing in this policy is intended to limit any rights a parent or guardian may have under applicable Ontario law.",
  },
];

const REGISTRATION_NOTES = [
  `Campers must be fully paid by ${DEADLINE_LABEL} before their special rate is considered secured.`,
  "Registration will be available by August 18, 2026, and each fully paid camper must be registered by August 21, 2026.",
  "Weeks in a bundle must be consecutive.",
  "All posted prices are before 13% HST.",
  "The program is subject to facility availability, permit approval, staffing and operational requirements.",
  "Optional trips are not included in the camp registration fee unless specifically stated.",
  "DARE to LOVE may take photographs and video during camp for memories and promotional purposes, consistent with the program's applicable media and consent terms.",
];

const COACHES = [
  { name: "Coach Mary", phone: "416-993-6899", tel: "+14169936899" },
  { name: "Coach Lillian", phone: "416-712-9992", tel: "+14167129992" },
];

/** One package as a card - the layout every screen narrower than a laptop gets. */
function PackageCard({ pkg }: { pkg: CampPackage }) {
  const price = campPricing(pkg);
  return (
    <article className="rounded-xl border-2 border-ink bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-2xl uppercase leading-none">{pkg.weeks} weeks</h3>
        {pkg.badge ? (
          <span className="rounded-lg border-2 border-ink bg-sun px-2 py-1 text-sm font-bold uppercase tracking-wide">
            {BADGE_LABELS[pkg.badge]}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-lg">{pkg.dates}</p>
      <p className="text-lg font-bold">{pkg.hours}</p>
      <p className="mt-4 font-display text-4xl leading-none text-brand">
        {formatDollars(pkg.lockInCents)}
        <span className="ml-2 align-middle text-lg font-normal text-ink">plus HST</span>
      </p>
      <p className="mt-1 text-lg">
        Send <strong>{formatMoney(price.lockInTotalCents)}</strong> with tax
      </p>
      <dl className="mt-4 space-y-1 border-t-2 border-ink pt-3 text-lg">
        <div className="flex justify-between gap-3">
          <dt>Regular 2027 rate</dt>
          <dd className="text-right">
            <span className="line-through">{formatDollars(price.regularCents)}</span>
            <span className="block text-base">{formatMoney(price.regularTotalCents)} with tax</span>
          </dd>
        </div>
        <div className="flex justify-between gap-3 font-bold text-brand">
          <dt>You save</dt>
          <dd className="text-right">
            {formatDollars(price.savingsCents)}
            <span className="block text-base">
              {formatMoney(price.savingsTotalCents)} with tax
            </span>
          </dd>
        </div>
      </dl>
    </article>
  );
}

/** What someone without a working code sees. Plain GET form, no JavaScript. */
function AccessGate({ wrongCode }: { wrongCode: boolean }) {
  return (
    <section className="court-grid px-4 py-16 sm:px-8">
      <div className="mx-auto max-w-xl rounded-xl border-2 border-ink bg-white p-7">
        <p className="eyebrow text-brand">Returning campers</p>
        <h1 className="mt-3 font-display text-3xl uppercase leading-none">
          Enter your access code
        </h1>
        <p className="mt-4 text-lg">
          The 2027 Lock It In! rates are for families returning from a previous DARE to LOVE St.
          Raymond camp. Your code is in the message the club sent you.
        </p>
        <form method="get" className="mt-6">
          <label htmlFor="code" className="block text-lg font-bold">
            Access code
          </label>
          <input
            id="code"
            name="code"
            type="text"
            required
            autoComplete="off"
            autoCapitalize="characters"
            aria-describedby={wrongCode ? "code-error" : undefined}
            className="mt-2 min-h-12 w-full rounded-lg border-2 border-ink px-4 text-lg uppercase"
          />
          {wrongCode ? (
            <p id="code-error" className="mt-2 text-lg font-bold text-brand">
              That code doesn&apos;t match. Check the message from the club, or call a coach below.
            </p>
          ) : null}
          <Button type="submit" size="lg" className="mt-5 w-full">
            See the rates
          </Button>
        </form>
        <div className="mt-7 border-t-2 border-ink pt-5 text-lg">
          <p className="font-bold">Don&apos;t have a code?</p>
          <ul className="mt-2 space-y-1">
            {COACHES.map((coach) => (
              <li key={coach.name}>
                {coach.name}:{" "}
                <a className="font-bold underline" href={`tel:${coach.tel}`}>
                  {coach.phone}
                </a>
              </li>
            ))}
            <li>
              <a className="break-all font-bold underline" href={`mailto:${CLUB_EMAIL}`}>
                {CLUB_EMAIL}
              </a>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

export async function LockItInPageSidelined({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const { code } = await searchParams;
  if (!isValidAccessCode(code, lockInCode())) {
    // Only complain about a wrong code when one was actually submitted; a bare
    // visit just gets the empty form.
    return <AccessGate wrongCode={code !== undefined && code !== ""} />;
  }
  const open = isLockInOpen(new Date());
  return (
    <>
      <PageHero
        eyebrow="Returning campers · 48 hours only"
        title="Lock It In! 2027 camp rates"
        intro={`Families from previous DARE to LOVE St. Raymond camps get first access to our special 2027 rates - up to ${formatMoney(bestSavingsTotalCents())} off with tax.`}
        image="/images/summer-camp-hero.jpg"
        imageAlt="DARE to LOVE summer campers during a day of activities"
      />

      <section className="border-b-2 border-ink bg-sun px-4 py-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
          <LockInCountdown deadlineLabel={DEADLINE_LABEL} />
          <div className="flex flex-wrap gap-3">
            <Button href="#how-to-lock-in" variant="dark" size="lg">
              How to lock in
            </Button>
            <Button href="#packages" variant="outline" size="lg">
              See the rates
            </Button>
          </div>
        </div>
      </section>

      <section id="packages" className="court-grid px-4 py-14 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow text-brand">2027 returning camper special rates</p>
          <h2 className="mt-3 font-display text-4xl uppercase leading-none">
            Six ways to lock it in
          </h2>
          <p className="mt-4 max-w-3xl text-xl">
            All prices are before 13% HST. Weeks in a bundle must be consecutive. The with-tax
            figure is the exact amount to send by e-transfer.
          </p>

          {/* Cards on phones and tablets, one table on a laptop. Same numbers,
              rendered from the same source, so the two cannot drift. */}
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:hidden">
            {CAMP_PACKAGES.map((pkg) => (
              <PackageCard key={pkg.id} pkg={pkg} />
            ))}
          </div>

          <div className="mt-8 hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse tabular-nums border-2 border-ink bg-white text-lg">
              <caption className="sr-only">
                2027 summer camp lock-in rates against the regular 2027 rates, before and after HST
              </caption>
              <thead className="bg-ink text-white">
                <tr className="text-left font-display uppercase">
                  <th scope="col" className="p-3">Program</th>
                  <th scope="col" className="p-3">Dates</th>
                  <th scope="col" className="p-3">Daily hours</th>
                  <th scope="col" className="p-3 text-right">Lock-in price</th>
                  <th scope="col" className="p-3 text-right">With tax</th>
                  <th scope="col" className="p-3 text-right">Regular 2027</th>
                  <th scope="col" className="p-3 text-right">With tax</th>
                  <th scope="col" className="p-3 text-right">You save</th>
                  <th scope="col" className="p-3 text-right">With tax you save</th>
                </tr>
              </thead>
              <tbody>
                {CAMP_PACKAGES.map((pkg) => {
                  const price = campPricing(pkg);
                  return (
                    <tr key={pkg.id} className="border-t-2 border-ink align-top">
                      <th scope="row" className="p-3 text-left font-bold">
                        {pkg.weeks} weeks
                      </th>
                      <td className="p-3">{pkg.dates}</td>
                      <td className="p-3">
                        {pkg.hours}
                        {pkg.badge ? (
                          <span className="ml-2 whitespace-nowrap rounded border-2 border-ink bg-sun px-2 py-0.5 text-sm font-bold uppercase">
                            {BADGE_LABELS[pkg.badge]}
                          </span>
                        ) : null}
                      </td>
                      <td className="p-3 text-right font-display text-2xl text-brand">
                        {formatDollars(price.lockInCents)}
                      </td>
                      <td className="p-3 text-right font-bold">
                        {formatMoney(price.lockInTotalCents)}
                      </td>
                      <td className="p-3 text-right line-through">
                        {formatDollars(price.regularCents)}
                      </td>
                      <td className="p-3 text-right line-through">
                        {formatMoney(price.regularTotalCents)}
                      </td>
                      <td className="p-3 text-right font-bold text-brand">
                        {formatDollars(price.savingsCents)}
                      </td>
                      <td className="p-3 text-right font-bold text-brand">
                        {formatMoney(price.savingsTotalCents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-lg">
            The regular 2027 rates apply from 11:01 am on August 15, 2026. Printed copies of this
            offer round the with-tax column to the nearest dollar; the figures here are exact.
          </p>

          <div className="mt-8 rounded-xl border-2 border-ink bg-brand-tint p-6">
            <h3 className="font-display text-2xl uppercase leading-[1.05]">
              Early drop-off, 8:00–9:00 am
            </h3>
            <p className="mt-3 text-lg">
              Add early drop-off for {formatDollars(EARLY_DROPOFF.weeklyCents)} per week plus HST,
              or take the bundle and pay less:
            </p>
            <ul className="mt-3 space-y-1 text-lg">
              <li>
                <strong>Five-week bundle:</strong> {formatDollars(EARLY_DROPOFF.fiveWeekCents)} plus
                HST ({formatMoney(totalWithHstCents(EARLY_DROPOFF.fiveWeekCents))} with tax)
              </li>
              <li>
                <strong>Six-week bundle:</strong> {formatDollars(EARLY_DROPOFF.sixWeekCents)} plus
                HST ({formatMoney(totalWithHstCents(EARLY_DROPOFF.sixWeekCents))} with tax)
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section id="how-to-lock-in" className="border-y-2 border-ink bg-night px-4 py-14 text-white sm:px-8">
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow text-sun">Three steps</p>
          <h2 className="mt-3 font-display text-4xl uppercase leading-none">How to lock it in</h2>
          <ol className="mt-8 grid gap-5 md:grid-cols-3">
            <li className="rounded-xl border-2 border-white/40 bg-white/5 p-6">
              <p className="font-display text-5xl leading-none text-sun">1</p>
              <h3 className="mt-3 font-display text-2xl uppercase leading-none">Pick your package</h3>
              <p className="mt-2 text-lg text-white/85">
                Choose the length and daily hours above, and add early drop-off if you need it.
              </p>
            </li>
            <li className="rounded-xl border-2 border-white/40 bg-white/5 p-6">
              <p className="font-display text-5xl leading-none text-sun">2</p>
              <h3 className="mt-3 font-display text-2xl uppercase leading-none">
                Send the e-transfer
              </h3>
              <p className="mt-2 text-lg text-white/85">
                Send the exact with-tax amount to{" "}
                <a className="break-all font-bold underline" href={`mailto:${CLUB_EMAIL}`}>
                  {CLUB_EMAIL}
                </a>
                . Put your camper&apos;s name and the package in the message. Payment must arrive
                before {DEADLINE_LABEL}.
              </p>
            </li>
            <li className="rounded-xl border-2 border-white/40 bg-white/5 p-6">
              <p className="font-display text-5xl leading-none text-sun">3</p>
              <h3 className="mt-3 font-display text-2xl uppercase leading-none">
                Register by Aug. 21
              </h3>
              <p className="mt-2 text-lg text-white/85">
                Registration opens by August 18, 2026. Every fully paid camper must be registered by
                August 21, 2026.
              </p>
            </li>
          </ol>
          <p className="mt-6 text-lg text-white/85">
            {open
              ? "Messages sent during the 48-hour window are answered the week of August 17, 2026. Payment, not a message, is what secures the rate."
              : "The special has closed. Messages are answered the week of August 17, 2026."}
          </p>
          <div className="mt-6">
            <Button href={`mailto:${CLUB_EMAIL}`} size="lg">
              Email the club
            </Button>
          </div>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-2">
          <div>
            <p className="eyebrow text-brand">Why families choose DARE to LOVE</p>
            <h2 className="mt-3 font-display text-4xl uppercase leading-[1.05]">
              A full day, built on purpose
            </h2>
            <ul className="mt-6 space-y-2 text-xl">
              {WHY_FAMILIES.map((item) => (
                <li key={item} className="flex gap-3">
                  <span aria-hidden="true" className="font-bold text-brand">
                    ✓
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border-2 border-ink bg-white p-6">
            <h2 className="font-display text-3xl uppercase leading-none">What&apos;s included</h2>
            <ul className="mt-5 space-y-2 text-lg">
              {INCLUDED.map((item) => (
                <li key={item} className="flex gap-3">
                  <span aria-hidden="true" className="font-bold text-brand">
                    •
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="court-grid px-4 py-14 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-6 md:grid-cols-3">
          <div className="rounded-xl border-2 border-ink bg-white p-6">
            <h2 className="font-display text-2xl uppercase leading-[1.05]">
              2027 location &amp; facility plan
            </h2>
            <p className="mt-3 text-lg">
              DARE to LOVE anticipates consolidating the summer program to the St. Raymond location
              for 2027. The final location and hours are subject to facility availability, permit
              approval and operational requirements.
            </p>
          </div>
          <div className="rounded-xl border-2 border-ink bg-white p-6">
            <h2 className="font-display text-2xl uppercase leading-[1.05]">
              Faith, character &amp; leadership
            </h2>
            <p className="mt-3 text-lg">
              DARE to LOVE uses its values as a framework for character development: Discipline,
              Attitude, Respect and Effort; Listen, Obey, Volunteer and Every Day, with
              &ldquo;to&rdquo; meaning Teach Others. The program also incorporates faith-based
              principles and opportunities for leadership, confidence, collaboration and life
              skills.
            </p>
          </div>
          <div className="rounded-xl border-2 border-ink bg-white p-6">
            <h2 className="font-display text-2xl uppercase leading-none">Optional trips</h2>
            <p className="mt-3 text-lg">
              Trips are optional and available for eligible campers. Trip locations, dates and costs
              will be confirmed closer to camp. Trip participation is not required to take part in
              the regular camp program.
            </p>
          </div>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-8">
        <div className="mx-auto max-w-4xl">
          <p className="eyebrow text-brand">Before you send payment</p>
          <h2 className="mt-3 font-display text-4xl uppercase leading-[1.05]">
            Important registration information
          </h2>
          <ul className="mt-6 space-y-2 text-lg">
            {REGISTRATION_NOTES.map((note) => (
              <li key={note} className="flex gap-3">
                <span aria-hidden="true" className="font-bold text-brand">
                  •
                </span>
                <span>{note}</span>
              </li>
            ))}
          </ul>

          <h2 className="mt-12 font-display text-4xl uppercase leading-[1.05]">
            Refund, cancellation &amp; program change policy
          </h2>
          <ol className="mt-6 space-y-5">
            {POLICY.map((clause, i) => (
              <li key={clause.heading} className="rounded-xl border-2 border-ink bg-white p-5">
                <h3 className="font-display text-xl uppercase leading-tight">
                  {i + 1}. {clause.heading}
                </h3>
                <p className="mt-2 text-lg">{clause.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-t-2 border-ink bg-brand-tint px-4 py-14 sm:px-8">
        <div className="mx-auto max-w-4xl text-center">
          <p className="eyebrow text-brand">Questions?</p>
          <h2 className="mt-3 font-display text-4xl uppercase leading-none">Talk to a coach</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {COACHES.map((coach) => (
              <a
                key={coach.name}
                href={`tel:${coach.tel}`}
                className="flex min-h-12 flex-col justify-center rounded-xl border-2 border-ink bg-white p-5 text-lg font-bold hover:bg-court"
              >
                {coach.name}
                <span className="font-display text-2xl">{coach.phone}</span>
              </a>
            ))}
          </div>
          <p className="mt-6 text-lg">
            <a className="break-all font-bold underline" href={`mailto:${CLUB_EMAIL}`}>
              {CLUB_EMAIL}
            </a>
          </p>
          <p className="mt-6 text-lg">
            Discipline • Attitude • Respect • Effort · Listen • Obey • Volunteer • Every Day ·
            &ldquo;to&rdquo; = Teach Others
          </p>
        </div>
      </section>
    </>
  );
}

// The promotion is over; see the SIDELINED notice at the top of this file.
// Returning notFound() rather than deleting the route means an old shared link
// gets the site's ordinary 404 instead of a live page quoting expired rates.
export default function LockItInRouteSidelined() {
  notFound();
}
