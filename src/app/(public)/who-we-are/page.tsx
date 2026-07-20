import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = { title: "Who We Are | DARE to LOVE Sports Club" };

const MILESTONES = [
  { year: "1999", text: "Founded as Corporate Sports Inc., promoting team spirit and wellness through sports." },
  { year: "2001–04", text: "The DARE acronym takes shape through community basketball camps." },
  { year: "2013", text: "DARE to LOVE Sports Club becomes an independent non-profit in Mississauga." },
  { year: "2015", text: "The club adopts the Steve Nash Youth Basketball Program." },
  { year: "2024–25", text: "Pickleball joins the club, followed by Canada’s first New Year’s Eve glow-in-the-dark pickleball tournament." },
];

const VALUES = [
  ["D", "Discipline"], ["A", "Attitude"], ["R", "Respect"], ["E", "Effort"],
  ["to", "Teach Others"], ["L", "Listen"], ["O", "Obey"], ["V", "Volunteer"], ["E", "Every day"],
];

export default function WhoWeArePage() {
  return (
    <>
      <PageHero
        eyebrow="Community first · Since 1999"
        title="Sport with purpose"
        intro="We use sport to build confidence, character, wellness, and a stronger sense of belonging for youth and adults."
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow text-brand">What our name means</p>
              <h2 className="mt-3 font-display text-4xl uppercase leading-none md:text-5xl">Values you can bring to every court</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {VALUES.map(([letter, word], index) => (
                <div key={`${letter}-${word}-${index}`} className="rounded-xl border-2 border-ink bg-white p-5">
                  <p className="font-display text-3xl text-brand">{letter}</p>
                  <p className="mt-1 font-bold">{word}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="bg-court px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-5xl">
          <p className="eyebrow text-brand">Our story</p>
          <h2 className="mt-3 font-display text-4xl uppercase md:text-5xl">A club that keeps moving forward</h2>
          <ol className="mt-10 border-t-2 border-ink">
            {MILESTONES.map((milestone) => (
              <li key={milestone.year} className="grid gap-3 border-b-2 border-ink py-6 sm:grid-cols-[9rem_1fr] sm:gap-8">
                <span className="font-display text-2xl text-brand">{milestone.year}</span>
                <p className="text-lg">{milestone.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="bg-brand-tint px-5 py-16 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-8 rounded-2xl border-2 border-ink bg-white p-7 md:grid-cols-[1fr_auto] md:items-center md:p-10">
          <div>
            <p className="eyebrow text-brand">Founded by Lillian Mendoza, MBA</p>
            <h2 className="mt-3 font-display text-3xl uppercase">A lifelong belief in team spirit and wellness</h2>
            <p className="mt-4 max-w-3xl text-lg">Lillian founded the independent organization in 2013 after beginning this work with Corporate Sports Inc. in 1999.</p>
          </div>
          <Button href="/contact" variant="dark" size="lg">Connect with us</Button>
        </div>
      </section>
    </>
  );
}
