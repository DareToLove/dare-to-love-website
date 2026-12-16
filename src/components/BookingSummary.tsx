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
  /** Who the night is for, in the wording players see - see skill-band.ts. */
  skillLevel: string;
  /** Gyms and court count the venue opens, e.g. "Gyms ABC; 6-9 courts". */
  courtNotes: string;
}

export interface SummarySelection {
  packageLabel: string | null;
  packagePerNight: boolean;
  packageCents: number;
  dates: { date: string }[];
  totalCents: number;
  /** A redeemed drop-in code, so the discount is visible before paying. */
  /** offCents is set when the code took dollars off rather than whole nights. */
  appliedCode: { code: string; freeNights: number; offCents?: number | null } | null;
  /** Money off from a promo code, already capped at the package total. */
  appliedPromo: { label: string; discountCents: number } | null;
}

export function BookingSummary({
  court,
  selection,
  unit = "night",
}: {
  court: CourtInfo;
  selection: SummarySelection;
  /** What one bookable date is called here - camp sells days, courts sell nights. */
  unit?: "night" | "day";
}) {
  return (
    <div
      data-testid="booking-summary"
      className="overflow-hidden rounded-2xl border-2 border-ink bg-white shadow-[0_12px_35px_rgb(16_35_63_/_0.12)]"
    >
      <div className="bg-ink px-5 py-5 text-white sm:px-6">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-sun">Your booking</p>
        <h2 className="mt-2 font-display text-2xl uppercase leading-none">{court.name}</h2>
        <p className="mt-3 inline-flex rounded-full bg-white/10 px-3 py-1.5 text-base font-bold">
          {court.dayLabel} · {court.timeLabel}
        </p>
      </div>
      <div className="p-5 sm:p-6">
        <div className="space-y-1">
          <p className="text-lg text-ink/70">{court.address}</p>
          {court.entryNotes && <p className="text-lg text-ink/70">{court.entryNotes}</p>}
          {court.courtNotes && <p className="text-lg text-ink/70">{court.courtNotes}</p>}
        </div>
        {court.skillLevel && (
          <p className="mt-3 text-lg">
            <span className="font-bold">Who plays:</span> {court.skillLevel}
          </p>
        )}
        <div className="mt-3">
          <AvailabilityBadge spots={court.spotsLeft} />
        </div>

        <div className="mt-5 border-t-2 border-dashed border-ink/25 pt-5">
          {selection.packageLabel ? (
            <>
              <div className="flex items-baseline justify-between gap-3 text-lg">
                <span>{selection.packageLabel}</span>
                <strong>
                  {formatMoney(selection.packageCents)}
                  {selection.packagePerNight ? `/${unit}` : ""}
                  {selection.packageCents > 0 && (
                    <span className="text-base font-normal"> + tax</span>
                  )}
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
                  <p className="mt-2 text-lg text-ink/70">Pick your {unit}(s) to see the total.</p>
                ))}
              {selection.appliedCode && selection.dates.length > 0 && (
                <p className="mt-2 flex justify-between gap-3 text-lg font-bold text-brand">
                  <span>{selection.appliedCode.code}</span>
                  <span>
                    &minus;
                    {selection.appliedCode.offCents != null ? (
                      formatMoney(selection.appliedCode.offCents)
                    ) : (
                      <>
                        {Math.min(selection.appliedCode.freeNights, selection.dates.length)} {unit}
                        {Math.min(selection.appliedCode.freeNights, selection.dates.length) === 1 ? "" : "s"}
                      </>
                    )}
                  </span>
                </p>
              )}
              {selection.appliedPromo && selection.appliedPromo.discountCents > 0 && (
                <p className="mt-2 flex justify-between gap-3 text-lg font-bold text-brand">
                  <span>{selection.appliedPromo.label}</span>
                  <span>&minus;{formatMoney(selection.appliedPromo.discountCents)}</span>
                </p>
              )}
              {(!selection.packagePerNight || selection.dates.length > 0) && (
                <p className="mt-5 flex items-baseline justify-between border-t border-ink/15 pt-4 text-lg">
                  <span>Total</span>
                  <strong className="font-display text-2xl">
                    {formatMoney(selection.totalCents)}
                    {selection.totalCents > 0 ? " +tax" : ""}
                  </strong>
                </p>
              )}
            </>
          ) : (
            <p className="text-lg text-ink/70">Choose a package to see your total.</p>
          )}
        </div>
      </div>
    </div>
  );
}
