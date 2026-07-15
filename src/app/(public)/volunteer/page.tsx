import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { SectionHeading } from "@/components/SectionHeading";

export const metadata: Metadata = { title: "Volunteer | DARE to LOVE Sports Club" };

const ROLES = [
  "Coach", "Assistant Coach", "Referee", "Scorekeeper",
  "Player", "Administrative", "Fundraising",
];

export default function VolunteerPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-8">Volunteer</h1>
      <p className="text-xl leading-relaxed max-w-prose">
        Our programs run on volunteers. If you'd like to give back through sport, we'd love to
        hear from you.
      </p>

      <div className="mt-12">
        <SectionHeading>How it works</SectionHeading>
        <ol className="space-y-4 text-lg max-w-prose list-decimal list-inside">
          <li>Email or text us that you'd like to volunteer (button below).</li>
          <li>Our Volunteer Committee will call or text you to set up a brief meeting.</li>
          <li>Complete the free Safe Sport Training (online, via the Coaching Association of Canada).</li>
        </ol>
        <p className="mt-4 text-lg max-w-prose">
          Successful applicants provide Vulnerable Sector Check documentation before the program
          begins — usually available online from your local police department.
        </p>
      </div>

      <div className="mt-12">
        <SectionHeading>Roles we need</SectionHeading>
        <ul className="flex flex-wrap gap-3">
          {ROLES.map((r) => (
            <li key={r} className="border-2 border-ink px-4 py-2 text-lg">{r}</li>
          ))}
        </ul>
      </div>

      <div className="mt-12 flex flex-wrap gap-4">
        <Button href="mailto:daretolovesportsclub@yahoo.com?subject=I want to volunteer" size="lg">
          Email us to volunteer
        </Button>
        <Button href="sms:4167129992" variant="outline" size="lg">Text 416-712-9992</Button>
      </div>
    </div>
  );
}
