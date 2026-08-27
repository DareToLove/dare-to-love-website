import Link from "next/link";
import {
  attendeeCountLabel,
  hiddenNote,
  type PublicAttendee,
} from "@/lib/roster-privacy";

export interface AttendeeNight {
  id: string;
  /** "Tue, Sep 15, 2026" */
  dateLabel: string;
  /** "7:00–9:00 pm", or null when the night runs at the usual weekly time. */
  timeLabel: string | null;
  shown: PublicAttendee[];
  hiddenCount: number;
  total: number;
}

/**
 * Who else is booked on the next few nights.
 *
 * The club asked for this for the social reason that people come back to a
 * night where they recognise somebody. Three rules shape it:
 *
 * 1. **Members only.** The caller renders this for a signed-in player and for
 *    nobody else. The registration page it sits on is public, and /privacy
 *    promises information is not shared outside the club - so a list of who is
 *    playing cannot be readable by the open internet.
 * 2. **First name and last initial.** Reduced in the query layer's sibling
 *    (src/lib/roster-privacy.ts), so this component never holds a full name,
 *    an address or a phone number to render by accident.
 * 3. **Opting out is normal.** People who asked not to be listed are counted
 *    but not named, and the note says so plainly rather than apologetically.
 *
 * Collapsed per night: a season session runs thirty dates and an open list of
 * all of them would bury the booking form underneath it.
 */
export function WhoIsComing({
  nights,
  className = "",
}: {
  nights: AttendeeNight[];
  className?: string;
}) {
  if (nights.length === 0) return null;

  return (
    <section className={`rounded-xl border-2 border-ink bg-court p-5 ${className}`}>
      <h2 className="font-display text-2xl uppercase">Who&rsquo;s playing</h2>
      <p className="mt-2 text-lg">
        Players who have booked the next few nights here. Only club members
        signed in can see this, and only first names.
      </p>

      <ul className="mt-4 space-y-2">
        {nights.map((night) => (
          <li key={night.id}>
            <details className="rounded-xl border-2 border-ink bg-white">
              <summary className="min-h-12 cursor-pointer content-center px-4 text-lg font-bold">
                {night.dateLabel}
                {night.timeLabel ? ` · ${night.timeLabel}` : ""} &mdash;{" "}
                <span className="font-normal">{attendeeCountLabel(night.total)}</span>
              </summary>
              <div className="border-t-2 border-ink px-4 py-3 text-lg">
                {night.shown.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {night.shown.map((p, i) => (
                      <li
                        key={`${p.name}-${i}`}
                        className="rounded-full border-2 border-ink bg-white px-3 py-1"
                      >
                        {p.name}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    {night.total === 0
                      ? "Nobody has booked this night yet. Be the first."
                      : "Nobody on this night is listed."}
                  </p>
                )}
                {hiddenNote(night.hiddenCount) && (
                  <p className="mt-3 text-base text-ink/70">{hiddenNote(night.hiddenCount)}</p>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>

      {/* Said here rather than only on the account page: the moment somebody
          notices their own name in a list is the moment they want to know how
          to take it out. */}
      <p className="mt-4 text-base text-ink/70">
        Would you rather not appear here?{" "}
        <Link
          href="/account"
          className="font-bold underline decoration-2 underline-offset-4"
        >
          Turn it off on your account page
        </Link>
        .
      </p>
    </section>
  );
}
