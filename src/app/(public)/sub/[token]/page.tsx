import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { subByToken, subNight } from "@/lib/queries/night-subs";
import { appointSubError, isSubToken, subIsLive } from "@/lib/night-sub";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { formatTime } from "@/lib/queries/locations";
import { SubForm } from "@/components/SubForm";

export const metadata: Metadata = {
  title: "Take a spot | DARE to LOVE Sports Club",
  // A link somebody was sent privately has no business in a search index.
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Where a sub lands when a bundler sends them the link.
 *
 * No sign-in and no payment. The seat was bought and paid for by the person who
 * cannot come; what is missing is who is standing in it, which is the whole
 * form. See src/lib/night-sub.ts for the rules and 0038_night_subs.sql for why
 * this is not a registration.
 */
export default async function SubPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Rejects a malformed token before it reaches the database, the same way
  // confirmation links do.
  if (!isSubToken(token)) notFound();

  const sub = await subByToken(token);
  const night = sub ? await subNight(token) : null;
  if (!sub || !night) notFound();

  const when = `${formatDateLong(night.play_date)}${
    night.start_time && night.end_time
      ? ` · ${formatTime(night.start_time)}–${formatTime(night.end_time)}`
      : ""
  }`;

  const closed = !subIsLive(sub)
    ? "This link has been cancelled. The person who sent it to you will know why - it usually means they found somebody else, or they can come after all."
    : appointSubError(
          { kind: night.kind, playDate: night.play_date, nightStatus: night.night_status },
          todayToronto()
        )
      ? "This night has passed or is no longer running, so there is nothing to cover."
      : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-3xl uppercase md:text-4xl">Take a spot</h1>
      <p className="mt-3 text-lg">
        <strong>{night.bought_by}</strong> cannot make this night and asked you to take their
        spot.
      </p>

      <div className="mt-6 rounded-xl border-2 border-ink bg-court p-5">
        <p className="text-xl font-bold">{when}</p>
        <p className="mt-1 text-lg">
          {night.location}
          <br />
          {night.location_address}
        </p>
        <p className="mt-3 text-lg">
          <strong>Nothing to pay.</strong> The spot is already paid for.
        </p>
      </div>

      {closed ? (
        <p role="status" className="mt-8 rounded-xl border-2 border-brand p-5 text-lg font-bold">
          {closed}
        </p>
      ) : sub.filled_at ? (
        <div className="mt-8 rounded-xl border-2 border-go p-5">
          <p className="text-lg font-bold text-go">
            {sub.first_name}, you are on the list for this night.
          </p>
          <p className="mt-2 text-lg">
            We have sent you a confirmation. Just turn up - bring indoor shoes with non-marking
            soles, and we have paddles and balls if you need them.
          </p>
          <p className="mt-4 text-lg">
            <Link href="/pickleball" className="underline decoration-2 underline-offset-4">
              See the rest of the season
            </Link>
          </p>
        </div>
      ) : (
        <>
          <h2 className="mt-10 font-display text-2xl uppercase">Your details</h2>
          <p className="mt-2 text-lg">
            We ask everyone who steps on a court the same questions - the coach on the night
            needs them, and the waiver has to be signed by whoever is playing.
          </p>
          <SubForm token={token} />
        </>
      )}
    </div>
  );
}
