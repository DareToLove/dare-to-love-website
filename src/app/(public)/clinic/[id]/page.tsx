import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { clinicById, signupsForClinic } from "@/lib/queries/clinics";
import {
  clinicLists,
  clinicPriceLabel,
  clinicPricingLine,
  clinicSignupError,
  clinicSpotsLeft,
} from "@/lib/clinic";
import { formatDateLong, todayToronto } from "@/lib/dates";
import { formatTime } from "@/lib/queries/locations";
import { ClinicSignupForm } from "@/components/ClinicSignupForm";

export const metadata: Metadata = {
  title: "Clinic | DARE to LOVE Sports Club",
};
export const dynamic = "force-dynamic";

/**
 * One clinic, and the two lists under it.
 *
 * A clinic runs beside an ordinary night - Coach Neil in gym C while play
 * carries on in the main gym - so the page says which night it belongs to
 * before it says anything else. Season players at that location come free and
 * everybody else pays the drop-in price; which list somebody lands on is worked
 * out from their booking when they sign up, not asked on the form.
 */
export default async function ClinicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ joined?: string }>;
}) {
  const { id } = await params;
  const { joined } = await searchParams;
  if (!/^\d+$/.test(id)) notFound();

  const clinic = await clinicById(id);
  if (!clinic) notFound();

  const signups = await signupsForClinic(id);
  const lists = clinicLists(signups);
  const spotsLeft = clinicSpotsLeft(clinic, signups);
  const closed = clinicSignupError(clinic, clinic, signups, clinic, todayToronto());

  const times =
    clinic.start_time && clinic.end_time
      ? `${formatTime(clinic.start_time)}–${formatTime(clinic.end_time)}`
      : clinic.night_start && clinic.night_end
        ? `${formatTime(clinic.night_start)}–${formatTime(clinic.night_end)}`
        : "";

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-display text-3xl uppercase md:text-4xl">{clinic.title}</h1>
      {clinic.coach_name && <p className="mt-2 text-lg">With Coach {clinic.coach_name}</p>}

      <div className="mt-6 rounded-xl border-2 border-ink bg-court p-5">
        <p className="text-xl font-bold">
          {formatDateLong(clinic.play_date)}
          {times ? ` · ${times}` : ""}
        </p>
        <p className="mt-1 text-lg">
          {clinic.location_name}
          {clinic.room ? ` · ${clinic.room}` : ""}
          <br />
          {clinic.location_address}
        </p>
        <p className="mt-3 text-lg">{clinicPricingLine(clinic, clinic.location_name)}</p>
        {spotsLeft !== null && (
          <p className="mt-1 text-lg font-bold">
            {spotsLeft === 0 ? "Full" : `${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left`}
          </p>
        )}
      </div>

      {clinic.description && <p className="mt-6 whitespace-pre-line text-lg">{clinic.description}</p>}

      {joined && (
        <p
          role="status"
          className="mt-6 rounded-lg border-2 border-ink bg-sun px-4 py-3 text-lg font-bold"
        >
          {joined === "free"
            ? "You are on the list. Nothing to pay - you are registered for the season here."
            : `You are on the list. Bring ${clinicPriceLabel(clinic.fee_cents)} to the door.`}
        </p>
      )}

      {closed ? (
        <p className="mt-6 rounded-lg border-2 border-ink bg-white px-4 py-3 text-lg">{closed}</p>
      ) : (
        <>
          <h2 className="mt-10 font-display text-2xl uppercase">Put your name down</h2>
          <ClinicSignupForm clinicId={clinic.id} />
        </>
      )}

      <h2 className="mt-10 font-display text-2xl uppercase">Who is coming</h2>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <div className="rounded-xl border-2 border-ink bg-white p-4">
          <h3 className="text-lg font-bold">Season players here ({lists.seasonPlayers.length})</h3>
          <ol className="mt-2 space-y-1 text-lg">
            {lists.seasonPlayers.map((signup, index) => (
              <li key={signup.id}>
                {index + 1}. {signup.first_name} {signup.last_name.slice(0, 1)}.
              </li>
            ))}
            {lists.seasonPlayers.length === 0 && <li className="text-lg">Nobody yet.</li>}
          </ol>
        </div>
        <div className="rounded-xl border-2 border-ink bg-white p-4">
          <h3 className="text-lg font-bold">
            Drop-ins at {clinicPriceLabel(clinic.fee_cents)} ({lists.dropIns.length})
          </h3>
          <ol className="mt-2 space-y-1 text-lg">
            {lists.dropIns.map((signup, index) => (
              <li key={signup.id}>
                {index + 1}. {signup.first_name} {signup.last_name.slice(0, 1)}.
              </li>
            ))}
            {lists.dropIns.length === 0 && <li className="text-lg">Nobody yet.</li>}
          </ol>
        </div>
      </div>
    </div>
  );
}
