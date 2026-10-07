import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { getProgramSchedule } from "@/lib/queries/schedule";
import { clinicsForNights } from "@/lib/queries/clinics";
import type { Clinic } from "@/lib/clinic";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { WEEKDAY_LABELS, monthGrid, monthLabel } from "@/lib/calendar-grid";
import {
  dayStatus,
  defaultMonthKey,
  groupNightsByMonth,
  monthKeyOf,
  nightStatusLabel,
  nightsByDate,
  nightsOnDate,
  seasonRange,
  type NightStatus,
  type ScheduleNight,
} from "@/lib/schedule";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Pickleball Schedule",
  description:
    "A month-by-month calendar of every pickleball night this season, which courts play when, and which nights are cancelled.",
  path: "/pickleball/schedule",
  image: "/og/schedule.jpg",
  imageAlt: "People enjoying a game of pickleball on an outdoor court",
});
export const dynamic = "force-dynamic";

/** Chip colours match the admin calendar, so staff and players read one legend. */
const STATUS_CLASSES: Record<NightStatus, string> = {
  available: "bg-court text-ink border-ink",
  full: "bg-sun text-ink border-ink",
  cancelled: "bg-brand text-white border-brand",
};

function StatusChip({ status }: { status: NightStatus }) {
  return (
    <span className={`rounded-full inline-block border-2 px-2 py-0.5 text-base font-bold ${STATUS_CLASSES[status]}`}>
      {nightStatusLabel(status)}
    </span>
  );
}

/**
 * The booking form for one court, with the night already picked.
 *
 * Somebody who has just found the night they want on a calendar is done
 * choosing; landing them on the court's form with that date still to select
 * would make them find it a second time.
 */
function registerHref(night: ScheduleNight): string {
  return `/register/${night.sessionId}?date=${night.playDate}`;
}

function NightRow({ night, clinics }: { night: ScheduleNight; clinics: Clinic[] }) {
  const off = night.status === "cancelled";
  const where = (
    <>
      {night.locationName}
      <span className="opacity-70"> · {night.city}</span>
    </>
  );
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ink/15 px-4 py-4 last:border-b-0">
      <span className={`min-w-56 text-lg font-bold ${off ? "line-through opacity-70" : ""}`}>
        {formatDateLong(night.playDate)}
      </span>
      <span className={`min-w-64 flex-1 text-lg ${off ? "line-through opacity-70" : ""}`}>
        {/* Only a night with room is a link. A full or cancelled court would
            land on a form that cannot take the booking, which is worse than
            plain text saying so. */}
        {night.status === "available" ? (
          <Link
            href={registerHref(night)}
            className="font-bold underline decoration-2 underline-offset-4"
          >
            {where}
          </Link>
        ) : (
          where
        )}
      </span>
      <span className={`text-lg ${off ? "line-through opacity-70" : ""}`}>{night.timeLabel}</span>
      <StatusChip status={night.status} />
      {/* A clinic runs beside the night in another room, with its own list.
          Named here because the schedule is where a player looks for it. */}
      {!off && clinics.length > 0 && (
        <span className="w-full text-lg">
          {clinics.map((clinic) => (
            <Link
              key={clinic.id}
              href={`/clinic/${clinic.id}`}
              className="mr-4 font-bold underline decoration-2 underline-offset-4"
            >
              Clinic: {clinic.title}
              {clinic.room ? ` (${clinic.room})` : ""}
            </Link>
          ))}
        </span>
      )}
    </li>
  );
}

/**
 * One square of the month grid.
 *
 * A phone gives each square about fifty pixels, which is not enough for a court
 * name, so the small screen gets the day number and one marker per court and
 * the detail comes from tapping through to the day. From `sm` up the square is
 * wide enough to name the court outright.
 */
function DayCell({
  day,
  nights,
  monthKey,
  today,
  selected,
}: {
  day: string | null;
  nights: ScheduleNight[];
  monthKey: string;
  today: string;
  selected: string | null;
}) {
  // Days outside the month keep the grid rectangular without pretending to be
  // dates: no number, no link, nothing to tap.
  if (!day) return <div className="min-h-16 border border-ink/40 bg-court/20 sm:min-h-28" />;

  const isToday = day === today;
  const isSelected = day === selected;
  const status = dayStatus(nights);
  const dayNumber = Number(day.slice(8));

  const dayHref = `/pickleball/schedule?month=${monthKey}&date=${day}`;
  const playing = nights.filter((n) => n.status !== "cancelled").length;
  const dayLabel =
    status === "cancelled"
      ? `${formatDateLong(day)}: no game`
      : `${formatDateLong(day)}: ${playing} ${playing === 1 ? "court" : "courts"} playing`;

  const dayNumberClasses = isToday
    ? "inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink text-base font-bold text-white"
    : "block text-base font-bold text-ink/70";

  const frame = `h-full min-h-16 border border-ink p-1 text-left align-top sm:min-h-28 ${
    isSelected ? "bg-court/40" : ""
  }`;
  const focus =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

  // A day with nothing on it is not a target at all.
  if (nights.length === 0) {
    return (
      <div className={`block ${frame}`}>
        <span className={dayNumberClasses}>{dayNumber}</span>
      </div>
    );
  }

  return (
    <div className={frame}>
      {/* Phones. Fifty pixels of square cannot hold a court name, let alone
          several tap targets side by side, so the whole square is one link to
          the night and the courts are markers coloured the way the legend is.
          The court links are on the day view that opens. */}
      <Link
        href={dayHref}
        aria-label={dayLabel}
        className={`block h-full hover:bg-sun/40 sm:hidden ${focus}`}
      >
        <span className={dayNumberClasses}>{dayNumber}</span>
        <span className="mt-1 flex flex-wrap gap-1">
          {nights.slice(0, 4).map((night) => (
            <span
              key={night.sessionDateId}
              className={`rounded-full h-2.5 w-2.5 border ${STATUS_CLASSES[night.status]}`}
            />
          ))}
          {nights.length > 4 && <span className="text-xs font-bold">+{nights.length - 4}</span>}
        </span>
      </Link>

      {/* Wider screens. Two different things to click, so they are two links:
          the date opens everything happening that night, and a court goes
          straight to its booking form with that night already picked. */}
      <div className="hidden h-full sm:block">
        <Link
          href={dayHref}
          aria-label={dayLabel}
          className={`${dayNumberClasses} hover:text-brand ${focus}`}
        >
          {dayNumber}
        </Link>
        <ul className="mt-1 space-y-1">
          {nights.slice(0, 3).map((night) => {
            // Only a night with room is a link. A full or cancelled court would
            // land on a form that cannot take the booking.
            const chip =
              // `truncate` deliberately not first: sql-tables.test.ts reads a
              // literal opening with a SQL verb as a query, and "truncate
              // border ..." parses as TRUNCATE on a table called `border`.
              `block border px-1 text-xs font-bold truncate ${STATUS_CLASSES[night.status]} ${
                night.status === "cancelled" ? "line-through" : ""
              }`;
            return (
              <li key={night.sessionDateId}>
                {night.status === "available" ? (
                  <Link
                    href={registerHref(night)}
                    title={`Register: ${night.locationName} · ${night.timeLabel}`}
                    className={`${chip} underline decoration-1 underline-offset-2 hover:bg-sun ${focus}`}
                  >
                    {night.locationName}
                  </Link>
                ) : (
                  <span className={chip} title={`${night.locationName} · ${night.timeLabel}`}>
                    {night.locationName}
                  </span>
                )}
              </li>
            );
          })}
          {nights.length > 3 && (
            <li>
              <Link href={dayHref} className={`block px-1 text-xs font-bold underline ${focus}`}>
                +{nights.length - 3} more
              </Link>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

/**
 * The season schedule players were asking for, drawn as a calendar.
 *
 * Two questions drove this page: when does the season start, and which nights
 * are off. Both were previously answered by hand in WhatsApp. The dates come
 * straight from what staff set at /admin/calendar, so a cancellation made there
 * shows here without anybody updating a second list.
 *
 * A month grid is how somebody already thinks about "which Tuesdays am I free":
 * they are looking for a shape, not reading dates one after another. Tapping a
 * square sets `?date=` and opens that night above the calendar - everywhere you
 * can play that day - so the same page answers "where can I play on the 28th"
 * without a second screen, and the month stays on screen underneath it. The
 * full list of nights is still printed below the grid, where a court name and
 * its time fit whole.
 */
export default async function PickleballSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string }>;
}) {
  const { month, date } = await searchParams;
  const nights = await getProgramSchedule("pickleball");
  // One query for every clinic in the season rather than one per night: there
  // are a handful of clinics and a few hundred nights.
  let clinics: Clinic[] = [];
  try {
    clinics = await clinicsForNights(nights.map((night) => night.sessionDateId));
  } catch (error) {
    // The schedule is the page; a clinic is an extra line on it. A database
    // that cannot answer for clinics must not take the season down with it.
    console.warn(String(error));
  }
  const clinicsByNight = new Map<string, Clinic[]>();
  for (const clinic of clinics) {
    const list = clinicsByNight.get(clinic.session_date_id) ?? [];
    list.push(clinic);
    clinicsByNight.set(clinic.session_date_id, list);
  }
  const today = todayToronto();
  const season = seasonRange(nights);
  const months = groupNightsByMonth(nights);
  const byDate = nightsByDate(nights);

  const dayNights = date ? nightsOnDate(nights, date) : null;
  // A chosen day decides the month it is shown in: a link to a date in October
  // has to open October, not leave the reader looking at September wondering
  // where the night went.
  const wanted = (date && monthKeyOf(date)) || month;
  const activeKey =
    wanted && months.some((m) => m.key === wanted) ? wanted : defaultMonthKey(months, today);
  const activeIdx = months.findIndex((m) => m.key === activeKey);
  const active = activeIdx === -1 ? null : months[activeIdx];
  const prev = activeIdx > 0 ? months[activeIdx - 1] : null;
  const next = activeIdx !== -1 && activeIdx < months.length - 1 ? months[activeIdx + 1] : null;
  const weeks = active ? monthGrid(active.key) : [];

  return (
    <>
      <Breadcrumbs trail={[{ name: "Play Pickleball", href: "/pickleball" }, { name: "Schedule", href: "/pickleball/schedule" }]} />
      <PageHero
        compact
        eyebrow="Pickleball"
        title="Season schedule"
        intro={
          season
            ? `The season runs ${formatDateLong(season.start)} to ${formatDateLong(season.end)}.`
            : "The schedule for this season has not been published yet."
        }
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />

      <section className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-5xl">
          {!nights.length && (
            <p className="rounded-xl border-2 border-ink p-6 text-lg">
              Once this season&rsquo;s dates are set they will appear here. In the meantime,{" "}
              <Link href="/contact" className="underline underline-offset-4">
                get in touch
              </Link>{" "}
              and we will tell you when your court starts.
            </p>
          )}

          {dayNights && (
            <div className="rounded-xl mb-8 border-2 border-ink p-4 sm:p-6">
              <h2 className="font-display text-2xl uppercase">{formatDateLong(date!)}</h2>
              {dayNights.length === 0 ? (
                <p className="mt-3 text-lg">
                  No pickleball is scheduled that day. Pick another square on the calendar below.
                </p>
              ) : (
                <>
                  <p className="mt-2 text-lg">
                    Where you can play, and what each court is doing that night.
                  </p>
                  <ul className="overflow-hidden rounded-xl mt-4 border-2 border-ink">
                    {dayNights.map((night) => (
                      <NightRow
                    key={night.sessionDateId}
                    night={night}
                    clinics={clinicsByNight.get(night.sessionDateId) ?? []}
                  />
                    ))}
                  </ul>
                </>
              )}
              <Link
                href={`/pickleball/schedule${activeKey ? `?month=${activeKey}` : ""}`}
                className="mt-4 inline-block min-h-12 content-center text-lg underline underline-offset-4"
              >
                Back to the whole month
              </Link>
            </div>
          )}

          {active && (
            <>
              {/* One legend for the page. "Full" is not "cancelled": the game
                  is on, it just cannot be booked, and somebody deciding whether
                  to turn up needs to know the difference. */}
              <ul className="mb-5 flex flex-wrap items-center gap-3">
                <li>
                  <StatusChip status="available" /> <span className="text-lg">open for booking</span>
                </li>
                <li>
                  <StatusChip status="full" /> <span className="text-lg">played, no spots left</span>
                </li>
                <li>
                  <StatusChip status="cancelled" /> <span className="text-lg">no game that night</span>
                </li>
              </ul>

              <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                {prev ? (
                  <Link
                    href={`/pickleball/schedule?month=${prev.key}`}
                    className="min-h-12 content-center text-lg underline underline-offset-4"
                  >
                    &larr; {monthLabel(prev.key)}
                  </Link>
                ) : (
                  <span />
                )}
                <h2 className="font-display text-2xl uppercase">{monthLabel(active.key)}</h2>
                {next ? (
                  <Link
                    href={`/pickleball/schedule?month=${next.key}`}
                    className="min-h-12 content-center text-lg underline underline-offset-4"
                  >
                    {monthLabel(next.key)} &rarr;
                  </Link>
                ) : (
                  <span />
                )}
              </div>

              <p className="mb-3 text-lg">
                Tap a day to see every court playing that night, or tap a court to book it.
              </p>

              {/* A grid rather than a table: seven columns have to fit a 375px
                  phone without sideways scrolling, and these squares are days,
                  not rows of data. The month's nights are listed underneath in
                  full, which is what a screen reader and a printer get. */}
              <div className="grid grid-cols-7 border-2 border-ink">
                {WEEKDAY_LABELS.map((label) => (
                  <div
                    key={label}
                    aria-hidden
                    className="border border-ink bg-ink px-1 py-2 text-center text-xs font-bold uppercase text-white sm:text-base"
                  >
                    {label}
                  </div>
                ))}
                {weeks.flat().map((day, i) => (
                  <DayCell
                    key={day ?? `blank-${i}`}
                    day={day}
                    nights={day ? byDate.get(day) ?? [] : []}
                    monthKey={active.key}
                    today={today}
                    selected={date ?? null}
                  />
                ))}
              </div>

              <h3 className="mt-10 font-display text-2xl uppercase">
                Every night in {monthLabel(active.key)}
              </h3>
              <ul className="overflow-hidden rounded-xl mt-4 border-2 border-ink">
                {active.nights.map((night) => (
                  <NightRow
                    key={night.sessionDateId}
                    night={night}
                    clinics={clinicsByNight.get(night.sessionDateId) ?? []}
                  />
                ))}
              </ul>
            </>
          )}

          {nights.length > 0 && (
            <p className="mt-8 text-lg">
              Ready to play?{" "}
              <Link href="/pickleball" className="underline underline-offset-4">
                Find a court and register
              </Link>
              . Cancellations are posted here as soon as we know, but check your court&rsquo;s
              WhatsApp group on the night for anything last-minute.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
