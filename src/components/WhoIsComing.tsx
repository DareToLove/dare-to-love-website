import Link from "next/link";
import { Icon } from "@/components/Icon";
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
 * One dropdown, shut until it is asked for. This sits on the booking page, and
 * the booking is what the page is for: four nights of names opened by default
 * pushed the form itself down the screen on a phone. Everything is inside it,
 * nights and names together, so opening it once shows the lot rather than
 * making somebody open a night at a time.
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
    <details className={`group rounded-xl border-2 border-ink bg-court ${className}`}>
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 p-4">
        {/* One line, always. This rides in the narrow booking column beside the
            summary card, and the display face is wide: at any larger size the
            heading and its own label wrap past each other. `whitespace-nowrap`
            is the part that holds it - the sizes alone still wrapped on a
            13-inch screen. */}
        <h2 className="font-display text-lg uppercase whitespace-nowrap">
          See who&rsquo;s playing
        </h2>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm">
          {nights.length === 1 ? "next night" : `next ${nights.length} nights`}
          <Icon
            name="chevron"
            className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </span>
      </summary>

      <div className="px-5 pb-5">
        <p className="text-lg">
          Players who have booked the next few nights here. Only club members
          signed in can see this, and only first names.
        </p>

        {/* No scroll of its own. The column this sits in is the scroller (see
            the aside in RegistrationForm), so the names run to their full
            length here and one wheel gesture moves the lot. A box inside a box,
            each with its own scrollbar, is what made this hard to read. */}
        <ul
          aria-label="Players booked on the next few nights"
          className="mt-4 space-y-3"
        >
          {nights.map((night) => (
            <li key={night.id} className="rounded-xl border-2 border-ink bg-white">
              <p className="border-b-2 border-ink px-4 py-3 text-lg font-bold">
                {night.dateLabel}
                {night.timeLabel ? ` · ${night.timeLabel}` : ""}{" "}
                <span className="font-normal">{attendeeCountLabel(night.total)}</span>
              </p>
              <div className="px-4 py-3 text-lg">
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
      </div>
    </details>
  );
}

/**
 * What a signed-out visitor sees in place of the list.
 *
 * The names themselves stay behind the same gate they have always been behind:
 * this renders no attendee data at all, and the query that would fetch it is
 * never run for a guest. What is new is that the gate says what it is, rather
 * than the panel simply not existing - somebody who was told "you can see who
 * is playing" should not be left looking for it.
 *
 * Deliberately the same shell as the real thing, so the panel does not jump
 * around when the same person signs in.
 */
export function WhoIsComingLocked({ className = "" }: { className?: string }) {
  return (
    <details className={`group rounded-xl border-2 border-ink bg-court ${className}`}>
      <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-2 p-4">
        {/* Same one-line treatment as the members' panel above, so the two do
            not change shape when somebody signs in. */}
        <h2 className="font-display text-lg uppercase whitespace-nowrap">
          See who&rsquo;s playing
        </h2>
        <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm">
          members only
          <Icon name="chevron" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
        </span>
      </summary>

      <div className="px-5 pb-5">
        <p className="text-lg">
          <strong>Sign in to see who&rsquo;s playing.</strong> Club members can see who has
          booked the next few nights here, by first name. We keep that inside the club, so it
          is not shown to the open internet.
        </p>
        <p className="mt-3 text-lg">
          <Link
            href="/account/login"
            className="font-bold underline decoration-2 underline-offset-4"
          >
            Sign in or create an account
          </Link>
          . It takes a minute, and it is free - your account also fills this form in for you
          next time.
        </p>
        <p className="mt-3 text-base text-ink/70">
          You do not need an account to book. The form below works exactly as it always has.
        </p>
      </div>
    </details>
  );
}
