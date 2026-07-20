import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { LocationFinder } from "@/components/LocationFinder";
import { PageHero } from "@/components/PageHero";
import { getSessionsByProgram } from "@/lib/queries/locations";

export const metadata: Metadata = { title: "FAITH over Fear Basketball | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function BasketballPage() {
  const sessions = await getSessionsByProgram("basketball");
  return (
    <>
      <PageHero
        eyebrow="Confidence on and off the court"
        title="FAITH over Fear Basketball"
        intro="Skills, drills, basketball IQ, and game play for young athletes in grades 4–8."
        image="/images/faith-over-fear-basketball.jpg"
        imageAlt="Young basketball players and supporters sharing the excitement of a game"
      />
      <section className="court-grid px-4 py-16 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 grid gap-5 md:grid-cols-3">
            {[
              ["Build the basics", "Footwork, positioning, passing, shooting, and decision-making."],
              ["Learn the game", "Coaches connect skills to basketball IQ and confident team play."],
              ["Play every night", "Training and drills are followed by game time whenever the gym allows."],
            ].map(([title, body]) => (
              <div key={title} className="rounded-xl border-2 border-ink bg-white p-6">
                <h2 className="font-display text-2xl uppercase">{title}</h2>
                <p className="mt-3 text-lg">{body}</p>
              </div>
            ))}
          </div>
          {sessions.length > 0 ? (
            <LocationFinder sessions={sessions} itemLabel="court" />
          ) : (
            <div className="max-w-3xl rounded-xl border-2 border-black bg-sun p-7 md:p-10">
              <p className="eyebrow">Registration update</p>
              <h2 className="mt-3 font-display text-3xl uppercase">Fall registration opens soon</h2>
              <p className="mt-4 text-xl">Get in touch and we&apos;ll let you know the moment it&apos;s live.</p>
              <div className="mt-6"><Button href="/contact" variant="dark" size="lg">Contact us</Button></div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
