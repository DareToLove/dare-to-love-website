import Link from "next/link";
import { Icon } from "./Icon";
import { Button } from "./Button";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { directionsUrl, relativeDay } from "@/lib/finder";
import type { SessionCardData } from "@/lib/queries/locations";
import { AvailabilityBadge, getAvailabilityTier } from "./AvailabilityBadge";

export function CourtCard({ s, distance }: { s: SessionCardData; distance: number | null }) {
  const tier = getAvailabilityTier(s.spotsLeftNext);
  const full = tier === "full";
  const soon = s.nextDate ? relativeDay(s.nextDate, todayToronto()) : null;
  return (
    <article data-testid="court-card" className="card-lift relative flex flex-col overflow-hidden rounded-xl border-2 border-ink bg-white">
      {s.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={s.photoUrl}
          alt=""
          className="h-44 w-full border-b-2 border-ink object-cover"
        />
      )}
      <div className="flex-1 p-6">
        <p className="eyebrow mb-2 text-sm text-brand">Community court</p>
        <h3 className="font-display text-2xl uppercase">
          <Link href={`/register/${s.sessionId}`} className="after:absolute after:inset-0">
            {s.locationName}
          </Link>
        </h3>
        <p className="mt-2 text-lg font-bold text-brand">
          {s.dayLabel} · {s.timeLabel}
        </p>
        {s.ageGroup && <p className="text-lg font-bold">{s.ageGroup}</p>}
        {s.whoPlays && (
          <p className="text-lg">
            <span className="font-bold">Who plays:</span> {s.whoPlays}
          </p>
        )}
        <p className="text-lg text-ink/70">{s.address}</p>
        {s.entryNotes && <p className="text-lg text-ink/70">{s.entryNotes}</p>}
        <a
          href={directionsUrl(s)}
          target="_blank"
          rel="noopener noreferrer"
          className="relative z-10 mt-2 inline-flex items-center gap-1 text-base font-bold text-ink underline decoration-2 underline-offset-4 hover:text-brand"
        >
          <Icon name="pin" className="h-5 w-5" /> Get directions
          <span className="sr-only"> to {s.locationName} (opens Google Maps)</span>
        </a>
        {distance != null && (
          <p className="mt-3 inline-block rounded-full border-2 border-ink bg-brand-tint px-3 py-2 text-base font-bold">
            {distance.toFixed(1)} km away
          </p>
        )}
        {s.nextDate && (
          <p className="mt-2 text-lg">
            Next game: {formatDateLong(s.nextDate)}
            {soon && <span className="font-bold text-brand"> · {soon}</span>}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-5 border-t-2 border-ink bg-court p-5">
        <div>
          <p className="text-xl font-bold">
            From {formatMoney(s.priceFromCents)}{" "}
            {s.priceFromCents > 0 && <span className="text-base font-normal">+ tax</span>}
          </p>
          <div className="mt-1">
            <AvailabilityBadge spots={s.spotsLeftNext} openLabel="Open" />
          </div>
        </div>
        <div className="relative z-10 shrink-0 text-right">
          {tier === "low" && (
            <p className="mb-1 text-sm font-bold uppercase tracking-wide text-[#8a5a00]">Filling fast</p>
          )}
          {full && !s.dropinsOffered ? (
            /* The page behind the button would only say "full" back. The link
               on the venue name still opens it for the schedule. */
            <p className="text-lg font-bold text-ink/70">No drop-ins</p>
          ) : (
            /* A full court's calendar is where a drop-in night with room shows
               up, so that is what the button says it opens. */
            <Button
              href={`/register/${s.sessionId}`}
              size="lg"
              variant={full ? "outline" : "primary"}
            >
              {full ? "View calendar" : "Register"}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
