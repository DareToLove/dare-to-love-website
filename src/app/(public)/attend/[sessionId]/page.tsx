import type { Metadata } from "next";
import { currentPlayer } from "@/lib/auth";
import { formatDateLong } from "@/lib/dates";
import { courtForCheckin, markPresent } from "@/lib/queries/checkin";
import { getPlayerProfile } from "@/lib/queries/player-profile";
import { Button } from "@/components/Button";
import { checkIn } from "./actions";

export const dynamic = "force-dynamic";
// A door poster's link, not a page for search engines.
export const metadata: Metadata = { title: "Attendance", robots: { index: false, follow: false } };

const inputCls = "w-full min-h-12 border-2 border-ink px-4 text-lg";
const labelCls = "block font-bold text-lg mb-1";

/**
 * Where the attendance QR on a gym door lands.
 *
 * Somebody signed in to a member account is marked the moment the page opens
 * and sees a tick - they scanned, they are here, there is nothing to ask them.
 * Everybody else gets two fields. The header stays: this is the club's page,
 * not a bare receipt, and a first-timer scanning it should see whose gym it is.
 */
export default async function AttendPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ k?: string; done?: string; error?: string }>;
}) {
  const { sessionId } = await params;
  const { k, done, error } = await searchParams;
  const court = await courtForCheckin(sessionId, k);

  if (!court) return <Shell title="Attendance">
    <p className="text-xl">This link is not one of ours. Ask your ambassador for the poster at the door.</p>
  </Shell>;

  const heading = `${court.location_name} · ${court.program_name}`;
  const night = court.night && court.night.status !== "cancelled" ? court.night : null;
  if (!night) return <Shell title={heading}>
    <p className="text-xl">
      <strong>No game at {court.location_name} tonight.</strong>{" "}
      {court.night ? "Tonight's night has been cancelled." : "Attendance opens on the day of a game."}
    </p>
  </Shell>;

  const player = await currentPlayer();
  if (player) {
    // The scan is the check-in. A member with a booking has a name on it; one
    // without is a walk-in named from their profile, or their address failing that.
    const profile = await getPlayerProfile(player.email);
    const name = `${profile?.firstName ?? ""} ${profile?.lastName ?? ""}`.trim() || player.email;
    await markPresent(court.session_id, night, name, player.email, player.userId);
    return <Shell title={heading}><Done date={night.play_date} /></Shell>;
  }

  if (done) return <Shell title={heading}><Done date={night.play_date} /></Shell>;

  return (
    <Shell title={heading}>
      <p className="text-xl">Tonight, {formatDateLong(night.play_date)}. Tell us who you are and you are in.</p>
      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mt-4 border-2 border-brand p-4 text-lg font-bold text-brand">
          {error === "busy"
            ? "Too many check-ins from this connection just now. Try again in a few minutes."
            : "Please enter your name and a valid email address."}
        </p>
      )}
      <form action={checkIn} className="mt-6 space-y-5">
        <input type="hidden" name="sessionId" value={court.session_id} />
        <input type="hidden" name="k" value={k} />
        <div>
          <label htmlFor="name" className={labelCls}>Your name</label>
          <input id="name" name="name" required maxLength={200} autoComplete="name" className={inputCls} />
        </div>
        <div>
          <label htmlFor="email" className={labelCls}>Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className={inputCls} />
          <p className="mt-1 text-base text-ink/70">The address you registered with, if you have one.</p>
        </div>
        <Button type="submit" size="lg">I&rsquo;m here</Button>
      </form>
      <p className="mt-6 text-lg">
        Have a member account?{" "}
        <a href="/account/login" className="font-bold text-brand underline decoration-2 underline-offset-4">
          Sign in
        </a>{" "}
        and scan again - no form next time.
      </p>
    </Shell>
  );
}

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="font-display text-3xl uppercase">{title}</h1>
      <div className="mt-6">{children}</div>
    </div>
  );
}

/** The tick. Text carries the meaning; the colour and the mark only underline it. */
function Done({ date }: { date: string }) {
  return (
    <div className="rounded-xl border-2 border-ink bg-court p-8 text-center">
      <svg aria-hidden="true" viewBox="0 0 64 64" className="mx-auto h-20 w-20">
        <circle cx="32" cy="32" r="30" fill="#1a7f37" />
        <path d="M18 33l9 9 19-20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="mt-4 text-2xl font-bold">You are signed in for attendance, thank you.</p>
      <p className="mt-2 text-lg text-ink/70">{formatDateLong(date)}</p>
    </div>
  );
}
