import type { Metadata } from "next";
import { Button } from "@/components/Button";

export const metadata: Metadata = { title: "Lead The Way | DARE to LOVE Sports Club" };

export default function LeadTheWayPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-8">Lead The Way</h1>
      <div className="space-y-6 text-lg max-w-prose leading-relaxed">
        <p>
          Children, youth and adults need to do the right things at the right time to develop in
          their sport or activity — whether they want to be hockey players, dancers, figure
          skaters or gymnasts.
        </p>
        <p>
          Long-Term Athlete Development (LTAD) describes the things athletes need to be doing at
          specific ages and stages. Our Lead The Way program applies LTAD across the sports we
          offer, for children, youth and adults.
        </p>
      </div>
      <div className="mt-10">
        <Button href="/contact" size="lg">Ask about Lead The Way</Button>
      </div>
    </div>
  );
}
