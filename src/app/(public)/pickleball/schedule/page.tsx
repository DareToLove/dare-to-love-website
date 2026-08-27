import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { getProgramSchedule } from "@/lib/queries/schedule";
import { formatDateLong, todayToronto } from "@/lib/dates";
import {
  defaultMonthKey,
  groupNightsByMonth,
  nightStatusLabel,
  nightsOnDate,
  seasonRange,
  type ScheduleNight,
} from "@/lib/schedule";

export const metadata: Metadata = {
  title: "Pickleball schedule | DARE to LOVE Sports Club",
  description:
    "Every pickleball night this season, which courts play when, and which nights are cancelled.",
};
export const dynamic = "force-dynamic";

function monthLabel(key: string): string {
  return new Date(`${key}-01T00:00:00`).toLocaleDateString("en-CA", {
    month: "long",
    year: "numeric",
  });
}

/** Chip colours match the admin calendar, so staff and players read one legend. */
const STATUS_CLASSES: Record<ScheduleNight["status"], string> = {
  available: "bg-court text-ink border-ink",
  full: "bg-sun text-ink border-ink",
  cancelled: "bg-brand text-white border-brand",
};

function StatusChip({ status }: { status: ScheduleNight["status"] }) {
  return (
    <span className={`inline-block border-2 px-2 py-0.5 text-base font-bold ${STATUS_CLASSES[status]}`}>
      {nightStatusLabel(status)}
    </span>
  );
}

function NightRow({ night }: { night: ScheduleNight }) {
  const off = night.status === "cancelled";
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ink/15 px-4 py-4 last:border-b-0">
      <span className={`min-w-56 text-lg font-bold ${off ? "line-through opacity-70" : ""}`}>
        {formatDateLong(night.playDate)}
      </span>
      <span className={`min-w-64 flex-1 text-lg ${off ? "line-through opacity-70" : ""}`}>
        {night.locationName}
        <span className="opacity-70"> · {night.city}</span>
      </span>
      <span className={`text-lg ${off ? "line-through opacity-70" : ""}`}>{night.timeLabel}</span>
      <StatusChip status={night.status} />
    </li>
  );
}

/**
 * The season schedule players were asking for.
 *
 * Two questions drove this page: when does the season start, and which nights
 * are off. Both were previously answered by hand in WhatsApp. The dates come
 * straight from what staff set at /admin/calendar, so a cancellation made there
 * shows here without anybody updating a second list.
 *
 * `?date=` narrows it to one night - everywhere you can play on that date - so
 * the same page answers "where can I play on the 28th" without a second screen.
 */
export default async function PickleballSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; date?: string }>;
}) {
  const { month, date } = await searchParams;
  const nights = await getProgramSchedule("pickleball");
  const today = todayToronto();
  const season = seasonRange(nights);
  const months = groupNightsByMonth(nights);

  const dayNights = date ? nightsOnDate(nights, date) : null;
  const activeKey = month && months.some((m) => m.key === month)
    ? month
    : defaultMonthKey(months, today);
  const activeIdx = months.findIndex((m) => m.key === activeKey);
  const active = activeIdx === -1 ? null : months[activeIdx];
  const prev = activeIdx > 0 ? months[activeIdx - 1] : null;
  const next = activeIdx !== -1 && activeIdx < months.length - 1 ? months[activeIdx + 1] : null;

  return (
    <>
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
        <div className="mx-auto max-w-4xl">
          {!nights.length && (
            <p className="border-2 border-ink p-6 text-lg">
              Once this season&rsquo;s dates are set they will appear here. In the meantime,{" "}
              <Link href="/contact" className="underline underline-offset-4">
                get in touch
              </Link>{" "}
              and we will tell you when your court starts.
            </p>
          )}

          {dayNights && (
            <div className="mb-8 border-2 border-ink p-4 sm:p-6">
              <h2 className="font-display text-2xl uppercase">{formatDateLong(date!)}</h2>
              {dayNights.length === 0 ? (
                <p className="mt-3 text-lg">
                  No pickleball is scheduled that day.{" "}
                  <Link href="/pickleball/schedule" className="underline underline-offset-4">
                    See the whole schedule
                  </Link>
                  .
                </p>
              ) : (
                <>
                  <p className="mt-2 text-lg">
                    Where you can play, and what each court is doing that night.
                  </p>
                  <ul className="mt-4 border-2 border-ink">
                    {dayNights.map((night) => (
                      <NightRow key={night.sessionDateId} night={night} />
                    ))}
                  </ul>
                  <Link
                    href="/pickleball/schedule"
                    className="mt-4 inline-block min-h-12 content-center text-lg underline underline-offset-4"
                  >
                    Back to the full schedule
                  </Link>
                </>
              )}
            </div>
          )}

          {!dayNights && active && (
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

              <ul className="border-2 border-ink">
                {active.nights.map((night) => (
                  <NightRow key={night.sessionDateId} night={night} />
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
