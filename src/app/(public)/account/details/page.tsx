import type { Metadata } from "next";
import Link from "next/link";
import { PlayerDetailsForm } from "@/components/PlayerDetailsForm";
import { requireRole } from "@/lib/auth";
import { getPeopleForEmail } from "@/lib/queries/players";
import { getPlayerProfile } from "@/lib/queries/player-profile";
import { prefillFrom } from "@/lib/player-prefill";
import { savePlayerDetails } from "../actions";

export const metadata: Metadata = {
  title: "Your details | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const EMPTY = {
  firstName: "",
  lastName: "",
  phone: "",
  dob: "",
  skillLevel: "",
  city: "",
  emergencyName: "",
  emergencyPhone: "",
  emergencyRelationship: "",
};

/**
 * Where a new account is sent the moment it is created, and where an existing
 * member edits what registration fills in for them.
 *
 * The form opens on whatever the club already knows: a saved profile first,
 * then the newest person booked on this address. Somebody who has booked here
 * before is confirming a page of answers rather than typing them, which is the
 * same bargain the registration form makes.
 */
export default async function AccountDetailsPage() {
  const { email } = await requireRole("player");

  const saved = email ? await getPlayerProfile(email).catch(() => null) : null;
  // A past booking only matters when nothing is saved yet; once a profile
  // exists it is the more recent statement of the same answers.
  let fromBooking: typeof EMPTY | null = null;
  if (!saved && email) {
    try {
      const person = (await getPeopleForEmail(email))[0];
      if (person) fromBooking = prefillFrom(person);
    } catch (error) {
      console.warn("past bookings unavailable for details form", String(error));
    }
  }

  const initial = { ...EMPTY, ...(fromBooking ?? {}), ...(saved ?? {}) };
  const returning = Boolean(saved);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-3xl uppercase leading-[1.05]">Your details</h1>
      <p className="mt-4 text-lg">
        {returning
          ? "Change anything here and your next booking form opens with the new answers."
          : "Fill these in once. Every booking form you open from now on arrives already filled in, and you can still change anything on the night."}
      </p>
      <p className="mt-3 text-lg text-ink/70">
        We ask about allergies and medical notes on each booking instead of saving them, so a
        coach always reads what you told us for that season.
      </p>

      <div className="mt-8">
        <PlayerDetailsForm
          action={savePlayerDetails}
          initial={initial}
          submitLabel={returning ? "Save changes" : "Save my details"}
        />
      </div>

      <p className="mt-8 text-lg">
        <Link href="/account" className="font-bold underline decoration-2 underline-offset-4">
          Back to my account
        </Link>
      </p>
    </div>
  );
}
