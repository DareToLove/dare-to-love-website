import Image from "next/image";
import { Button } from "@/components/Button";
import { LocationFinder } from "@/components/LocationFinder";
import { PageHero } from "@/components/PageHero";
import { getSessionsByProgram } from "@/lib/queries/locations";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "FAITH over Fear Youth Basketball",
  description:
    "Youth basketball for grades 7 and up in Mississauga, Brampton and across Peel Region: skills, confidence, basketball IQ and real game play, coached by people who know the community.",
  path: "/basketball",
  image: "/og/basketball.jpg",
  imageAlt: "A young basketball player dribbling on an outdoor court",
});
export const dynamic = "force-dynamic";

const MOMENTS = [
  { image: "/images/basketball-scotiabank-arena.jpg", alt: "DARE to LOVE players at Scotiabank Arena" },
  { image: "/images/basketball-raptors-kids.jpg", alt: "Young athletes at a Raptors game" },
  { image: "/images/basketball-players.jpg", alt: "Two young players during a basketball game" },
];

export default async function BasketballPage() {
  const sessions = await getSessionsByProgram("basketball");
  return (
    <>
      <Breadcrumbs trail={[{ name: "Basketball", href: "/basketball" }]} />
      <PageHero
        eyebrow="Confidence on and off the court"
        title="FAITH over Fear Basketball"
        intro="Skills, drills, basketball IQ, and game play for young athletes in grades 7 and up."
        image="/images/basketballs-court.jpg"
        imageAlt="Two basketballs on an indoor hardwood and blue court"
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
          <div className="mt-12">
            <p className="eyebrow text-brand">From the program</p>
            <h2 className="mt-3 font-display text-3xl uppercase leading-none">Moments on the court</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {MOMENTS.map((m) => (
                <div key={m.image} className="relative aspect-[4/3] overflow-hidden rounded-xl border-2 border-ink">
                  <Image src={m.image} alt={m.alt} fill className="object-cover" sizes="(min-width: 640px) 33vw, 100vw" />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-12">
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
        </div>
      </section>
    </>
  );
}
