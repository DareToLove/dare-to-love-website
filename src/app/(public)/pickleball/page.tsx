import type { Metadata } from "next";
import { LocationFinder } from "@/components/LocationFinder";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "Play Pickleball | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function PickleballPage() {
  const sessions = await getSessionsByProgram("pickleball");

  return (
    <section className="court-grid px-4 py-8 sm:px-8 md:py-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-7 max-w-4xl">
          <p className="eyebrow text-brand">Pickleball registration</p>
          <h1 className="mt-2 font-display text-4xl uppercase leading-none text-ink sm:text-5xl">
            Find a court and play
          </h1>
          <p className="mt-3 text-lg">
            Filter by city or day, choose a court, and register. New players are welcome.
          </p>
        </div>

        <LocationFinder sessions={sessions} itemLabel="court" />
      </div>
    </section>
  );
}
