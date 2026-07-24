import { formatDateLong } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { AvailabilityBadge } from "./AvailabilityBadge";

export interface CourtInfo {
  name: string;
  dayLabel: string;
  timeLabel: string;
  address: string;
  entryNotes: string | null;
  spotsLeft: number;
}

export interface SummarySelection {
  packageLabel: string | null;
  packagePerNight: boolean;
  packageCents: number;
  dates: { date: string }[];
  totalCents: number;
}

export function BookingSummary({
  court,
  selection,
}: {
  court: CourtInfo;
  selection: SummarySelection;
}) {
  return (
    <div data-testid="booking-summary" className="border-2 border-ink bg-court/50 p-6">
      <h2 className="font-display text-xl uppercase">Your booking</h2>
      <p className="mt-2 text-lg font-bold">{court.name}</p>
      <p className="text-lg">
        {court.dayLabel} · {court.timeLabel}
      </p>
      <p className="text-lg text-ink/70">{court.address}</p>
      {court.entryNotes && <p className="text-lg text-ink/70">{court.entryNotes}</p>}
      <div className="mt-2">
        <AvailabilityBadge spots={court.spotsLeft} />
      </div>

      <hr className="my-4 border-t-2 border-ink" />

      {selection.packageLabel ? (
        <>
          <div className="flex items-baseline justify-between gap-3 text-lg">
            <span>{selection.packageLabel}</span>
            <strong>
              {formatMoney(selection.packageCents)}
              {selection.packagePerNight ? "/night" : ""}
            </strong>
          </div>
          {selection.packagePerNight &&
            (selection.dates.length > 0 ? (
              <ul className="mt-2 space-y-1 text-lg">
                {selection.dates.map((d) => (
                  <li key={d.date} className="flex justify-between gap-3">
                    <span>{formatDateLong(d.date)}</span>
                    <span>{formatMoney(selection.packageCents)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-lg text-ink/70">Pick your night(s) to see the total.</p>
            ))}
          {(!selection.packagePerNight || selection.dates.length > 0) && (
            <p className="mt-4 text-2xl">
              Total: <strong>{formatMoney(selection.totalCents)}{selection.totalCents > 0 ? " +tax" : ""}</strong>
            </p>
          )}
        </>
      ) : (
        <p className="text-lg text-ink/70">Choose a package to see your total.</p>
      )}
    </div>
  );
}
