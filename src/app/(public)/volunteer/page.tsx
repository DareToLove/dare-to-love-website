import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = { title: "Volunteer | DARE to LOVE Sports Club" };

const ROLES = ["Coach", "Assistant Coach", "Referee", "Scorekeeper", "Player", "Administration", "Fundraising"];
const STEPS = [
  ["01", "Say hello", "Email or text us and tell us how you’d like to help."],
  ["02", "Meet the team", "Our Volunteer Committee will arrange a short call or meeting."],
  ["03", "Get ready", "Complete free Safe Sport Training and provide a Vulnerable Sector Check."],
];

export default function VolunteerPage() {
  return (
    <>
      <PageHero
        eyebrow="Your time makes play possible"
        title="Help your community move"
        intro="Coaching, keeping score, lending a hand. There are many ways to share your time and talents."
        image="/images/coach-gym.jpg"
        imageAlt="A volunteer coach working with young players in a gym"
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow text-brand">Three simple steps</p>
          {/* "VOLUNTEERING" in the display face overruns a 320px phone at
              text-4xl, so it steps down and may break rather than scroll. */}
          <h2 className="mt-3 break-words font-display text-3xl uppercase sm:text-4xl md:text-5xl">
            How volunteering works
          </h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map(([number, title, body]) => (
              <li key={number} className="rounded-xl border-2 border-ink bg-white p-6">
                <span className="font-display text-3xl text-brand">{number}</span>
                <h3 className="mt-5 text-2xl font-bold">{title}</h3>
                <p className="mt-2 text-lg">{body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-14 grid gap-8 rounded-2xl border-2 border-black bg-sun p-7 md:grid-cols-[0.75fr_1.25fr] md:p-10">
            <div>
              <p className="eyebrow">Where you can help</p>
              <h2 className="mt-3 font-display text-3xl uppercase">Bring what you do best</h2>
            </div>
            <ul className="flex flex-wrap content-start gap-3">
              {ROLES.map((role) => <li key={role} className="rounded-full border-2 border-ink bg-white px-4 py-2 font-bold">{role}</li>)}
            </ul>
          </div>
          <p className="mt-10 text-lg">
            Giving time isn&rsquo;t the only way to help. Interested in becoming a partner?{" "}
            <Link href="/partners/join" className="font-bold underline decoration-2 underline-offset-4">
              Join our application
            </Link>
            .
          </p>
        </div>
      </section>
      <section className="bg-brand px-5 py-14 text-white sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-7 md:flex-row md:items-center">
          <div><p className="eyebrow text-white/75">Ready to pitch in?</p><h2 className="mt-2 font-display text-4xl uppercase">We’d love to hear from you.</h2></div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button href="mailto:daretolovesportsclub@yahoo.com?subject=I want to volunteer" variant="ghost" size="lg">Email the club</Button>
            <Button href="sms:4167129992" variant="ghost" size="lg">Text us</Button>
          </div>
        </div>
      </section>
    </>
  );
}
