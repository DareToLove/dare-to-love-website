import type { Metadata } from "next";
import Link from "next/link";
import { requireAmbassador } from "@/lib/auth";
import { getAmbassadorSessions } from "@/lib/queries/ambassadors";
import { formatTime } from "@/lib/queries/locations";
import { programChip } from "@/lib/programs";

export const metadata: Metadata = { title: "Your courts | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

const DAY_LABELS = [
  "Sundays",
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
];

export default async function AmbassadorHomePage() {
  const { userId, email } = await requireAmbassador();
  const sessions = await getAmbassadorSessions(userId);

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="font-display text-3xl md:text-4xl uppercase">Your courts</h1>
      <p className="mt-2 text-lg">Signed in as {email}.</p>

      {sessions.length === 0 ? (
        // Not an error. An account can exist before the club has assigned a
        // location to it, and the person reading this cannot fix that
        // themselves - so it says who can.
        <p className="mt-8 rounded-xl border-2 border-ink bg-court p-6 text-lg">
          No courts are assigned to this account yet. The club office assigns them - ask them to
          add you to your location and it will appear here.
        </p>
      ) : (
        <ul className="mt-8 space-y-4">
          {sessions.map((s) => (
            <li key={s.session_id} className="relative rounded-xl border-2 border-ink p-6">
              {/* One school can host two sports, so two cards can share a name. */}
              <span
                className={`absolute right-4 top-4 rounded-full border-2 bg-white px-3 py-1 text-base font-bold ${programChip(s.program_slug, s.program_name).classes}`}
              >
                {programChip(s.program_slug, s.program_name).label}
              </span>
              <h2 className="pr-32 font-display text-2xl uppercase">{s.location_name}</h2>
              <p className="mt-1 text-lg">
                {s.program_name} &middot; {DAY_LABELS[s.weekday]}{" "}
                {formatTime(s.start_time)}&ndash;{formatTime(s.end_time)}
              </p>
              <p className="mt-1 text-lg">{s.location_address}</p>
              {s.gate_token ? (
                <p className="mt-3 text-lg">
                  Private to <strong>{s.gate_label || "your group"}</strong>.
                </p>
              ) : (
                // Worth saying out loud: an ambassador on an open session has a
                // roster and a register, but no link to hand out, and would
                // otherwise go looking for one.
                <p className="mt-3 text-lg">
                  Open to everyone. There is no sign-up link for this one - anybody can book it
                  from the website.
                </p>
              )}
              <Link
                href={`/ambassador/${s.session_id}`}
                className="mt-4 inline-block font-bold text-brand underline decoration-2 underline-offset-4 text-lg"
              >
                Open this court
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
