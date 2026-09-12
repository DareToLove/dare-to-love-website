import type { GateVerdict } from "@/lib/session-gate";

/**
 * What somebody sees when a location belongs to a private group and they are
 * not (yet) part of it.
 *
 * Not a 404. The club publishes its locations and this one is already listed as
 * full, so hiding the page teaches nobody anything and just looks broken to the
 * member who followed a link their organiser sent. The panel says what is true -
 * this court is arranged by a group, ask them for the link - and says nothing
 * about who is in that group.
 *
 * The schedule and court details above it stay on the page, because somebody
 * who cannot get into this night can still use them to pick another one.
 */
export function PrivateSessionNotice({
  verdict,
  label,
}: {
  /** Anything other than "open"; "open" renders nothing. */
  verdict: GateVerdict;
  /** The group's name, when it has one. */
  label?: string;
}) {
  if (verdict === "open") return null;

  // The group's name is only for people who proved they hold the link. Anyone
  // can reach this URL, and the label is often a person's name - "Tony's
  // Tuesday group" - so naming it to a stranger tells them who plays where.
  // `needs_token` is exactly the case where they have not proved anything.
  const named = verdict !== "needs_token" && label && label.trim();
  const group = named ? named : "a private group";

  return (
    <div className="rounded-xl border-2 border-ink bg-court p-6 text-xl">
      {/* To the public this court is full, full stop - the finder card says
          the same and never "private". The second line is for the member who
          plays here and arrived without their organiser's link. */}
      {verdict === "needs_token" && (
        <>
          <p>
            <strong>This session is full for the season.</strong> No further spots are open
            here.
          </p>
          <p className="mt-4 text-lg">
            If you already play at this court with a group, use the sign-up link your
            organiser sent you - it opens this same page with your group&rsquo;s access
            included. Otherwise, <a className="underline" href="/pickleball">choose another
            night</a>.
          </p>
        </>
      )}

      {verdict === "needs_signin" && (
        <>
          <p>
            <strong>Almost there.</strong> {group} asks players to sign in before signing up for a
            night.
          </p>
          <p className="mt-4 text-lg">
            <a
              className="font-bold text-brand underline decoration-2 underline-offset-4"
              href="/account/login"
            >
              Sign in
            </a>{" "}
            - it takes an email address and a code, with no password to remember - then open
            your group&rsquo;s link again and you will come straight to the form.
          </p>
        </>
      )}

      {verdict === "not_allowed" && (
        <>
          <p>
            <strong>This address is not on {group}&rsquo;s list.</strong>
          </p>
          <p className="mt-4 text-lg">
            If you booked with a different email in the past, sign in with that one instead.
            Otherwise your organiser can add you - they keep the list themselves.
          </p>
        </>
      )}

      <p className="mt-4 text-lg">
        Plenty of nights are open to everyone:{" "}
        <a className="font-bold underline decoration-2 underline-offset-4" href="/pickleball">
          see the other venues
        </a>
        .
      </p>
    </div>
  );
}
