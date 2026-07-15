import type { Metadata } from "next";
import { LocationFinder } from "@/components/LocationFinder";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "Play Pickleball | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function PickleballPage() {
  const sessions = await getSessionsByProgram("pickleball");
  return (
    <>
      <section className="bg-ink text-white px-4 py-14">
        <div className="mx-auto max-w-6xl">
          <h1 className="font-display text-4xl md:text-6xl uppercase">Play Pickleball</h1>
          <p className="mt-4 text-xl md:text-2xl text-white/85 max-w-2xl">
            Leagues, games, clinics and more — for first timers, competitors, and everything in
            between. Pick the court nearest you and register in 2 minutes.
          </p>
        </div>
      </section>
      <section className="px-4 py-12">
        <div className="mx-auto max-w-6xl">
          <LocationFinder sessions={sessions} itemLabel="court" />
        </div>
      </section>
      <section className="bg-court px-4 py-10">
        <div className="mx-auto max-w-6xl text-lg space-y-2">
          <p>Every location is guaranteed a minimum of 8 game nights per session.</p>
          <p>
            Seasonal rates are 100% refundable up to 15 days before your location&apos;s start
            date. Drop-in payments are not refundable.
          </p>
        </div>
      </section>
    </>
  );
}
