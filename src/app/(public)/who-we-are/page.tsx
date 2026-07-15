import type { Metadata } from "next";
import { SectionHeading } from "@/components/SectionHeading";

export const metadata: Metadata = { title: "Who We Are | DARE to LOVE Sports Club" };

const MILESTONES = [
  { year: "1999", text: "Founded as Corporate Sports Inc., promoting team spirit and wellness through sports." },
  { year: "2001–2004", text: "The DARE acronym is established during basketball camps." },
  { year: "2013", text: "DARE to LOVE Sports Club becomes an independent non-profit in Mississauga, Ontario." },
  { year: "2015", text: "Adopts the Steve Nash Youth Basketball Program." },
  { year: "2024–2025", text: "Introduces pickleball and hosts Canada's first New Year's Eve Glow in the Dark Pickleball Tournament." },
];

export default function WhoWeArePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-8">Who We Are</h1>

      <p className="text-xl leading-relaxed max-w-prose">
        DARE to LOVE Sports Club is a non-profit based in Mississauga, Ontario, dedicated to
        promoting biblical principles, family values, and a relationship with God through sports.
        Our mission: to instill virtues and values in youth and adults through engaging sports
        programs, fostering personal growth, community involvement, and a deeper relationship
        with God.
      </p>

      <div className="mt-12">
        <SectionHeading>What our name means</SectionHeading>
        <ul className="space-y-3 text-xl max-w-prose">
          <li><strong className="text-brand">DARE</strong> — Discipline, Attitude, Respect, and Effort</li>
          <li><strong className="text-brand">to</strong> — Teach Others</li>
          <li><strong className="text-brand">LOVE</strong> — Listen, Obey, Volunteer, and do it Every day</li>
        </ul>
      </div>

      <div className="mt-12">
        <SectionHeading>Our story</SectionHeading>
        <ul className="space-y-6">
          {MILESTONES.map((m) => (
            <li key={m.year} className="flex gap-6">
              <span className="font-display text-brand text-xl shrink-0 w-28">{m.year}</span>
              <p className="text-lg">{m.text}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-12">
        <SectionHeading>Our founder</SectionHeading>
        <p className="text-lg max-w-prose">
          Lillian Mendoza, MBA, founded the organization in 2013, after beginning to promote team
          spirit and wellness through sports in 1999 with Corporate Sports Inc.
        </p>
      </div>
    </div>
  );
}
