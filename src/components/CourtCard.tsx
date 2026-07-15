import Link from "next/link";
import { Button } from "./Button";
import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { SessionCardData } from "@/lib/queries/locations";

function AvailabilityBadge({ spots }: { spots: number }) {
  if (spots === 0) {
    return (
      <p className="font-display uppercase text-brand text-lg">Full — drop-ins may open</p>
    );
  }
  if (spots <= 5) {
    return <p className="font-bold text-lg text-[#8a5a00]">Only {spots} spots left</p>;
  }
  return <p className="font-bold text-lg text-go">Open</p>;
}

export function CourtCard({ s, distance }: { s: SessionCardData; distance: number | null }) {
  const full = s.spotsLeftNext === 0;
  return (
    <div data-testid="court-card" className="relative border-2 border-ink bg-white md:flex">
      {s.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={s.photoUrl}
          alt=""
          className="h-48 w-full border-b-2 border-ink object-cover md:h-auto md:w-64 md:border-b-0 md:border-r-2"
        />
      )}
      <div className="flex-1 p-6">
        <h3 className="font-display text-2xl uppercase">
          <Link href={`/register/${s.sessionId}`} className="after:absolute after:inset-0">
            {s.locationName}
          </Link>
        </h3>
        <p className="mt-1 text-lg font-bold">
          {s.dayLabel} · {s.timeLabel}
        </p>
        <p className="text-lg text-ink/70">{s.address}</p>
        {s.entryNotes && <p className="text-lg text-ink/70">{s.entryNotes}</p>}
        {distance != null && (
          <p className="mt-2 inline-block border-2 border-ink px-3 py-1 text-lg font-bold">
            {distance.toFixed(1)} km away
          </p>
        )}
        {s.nextDate && <p className="mt-2 text-lg">Next game: {formatDateLong(s.nextDate)}</p>}
      </div>
      <div className="flex flex-col justify-between gap-3 border-t-2 border-ink bg-court/50 p-6 md:w-60 md:border-l-2 md:border-t-0">
        <div>
          <p className="text-2xl font-bold">
            From {formatMoney(s.priceFromCents)} <span className="text-base font-normal">+tax</span>
          </p>
          <div className="mt-2">
            <AvailabilityBadge spots={s.spotsLeftNext} />
          </div>
        </div>
        <div className="relative z-10">
          <Button
            href={`/register/${s.sessionId}`}
            size="lg"
            variant={full ? "outline" : "primary"}
            className="w-full"
          >
            {full ? "Join drop-in list" : "Register"}
          </Button>
        </div>
      </div>
    </div>
  );
}
