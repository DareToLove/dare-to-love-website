import type { Metadata } from "next";
import { SectionHeading } from "@/components/SectionHeading";

export const metadata: Metadata = { title: "Policies | DARE to LOVE Sports Club" };

const DOCS: { group: string; items: { name: string; file: string }[] }[] = [
  {
    group: "Conduct & Ethics",
    items: [
      { name: "DARE Code of Conduct Policy", file: "/policies/Code-of-Conduct-DARE-to-LOVE-Sports-Club-as-of-Jan.-2023.pdf" },
      { name: "NCCP Code of Ethics", file: "/policies/NCCP-Code-of-Ethics_V6.1_2020_-ENG.pdf" },
    ],
  },
  {
    group: "Athlete Protection",
    items: [
      { name: "Athlete Protection Guidelines 1.1.2", file: "/policies/1.1.2-Athlete-Protection-Guidelines.pdf" },
      { name: "Athlete Protection Guidelines 1.1.2A", file: "/policies/1.1.2A-Athlete-Protection-Guidelines.pdf" },
      { name: "Background Screening Policy (2024, revised)", file: "/policies/Background_Screening_Policy_2024_REVISED.pdf" },
    ],
  },
  {
    group: "Safety & Health",
    items: [
      { name: "Concussion Policy", file: "/policies/Concussion_Policy.pdf" },
      { name: "Emergency Action Plan", file: "/policies/Emergency_Action_Plan.pdf" },
    ],
  },
  {
    group: "Organization",
    items: [
      { name: "DARE to LOVE Sports Club Bylaws", file: "/policies/By-Laws_DARE_to_LOVE_Sports_Club.pdf" },
      { name: "Canada Basketball EDI Pledge", file: "/policies/Canada_Basketball_-EDI_-Pledge.pdf" },
      { name: "Canada Basketball Verification Program Standards", file: "/policies/Canada_Basketball_Verification_Program_Standards.pdf" },
    ],
  },
];

export default function PoliciesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-8">Policies</h1>

      <p className="text-xl max-w-prose">
        We follow the <strong>Rule of Two</strong>: all interactions and communications are in
        open, observable, and justifiable settings.
      </p>
      <p className="mt-4 text-lg max-w-prose">
        Concerns about harassment, abuse or discrimination? The Canadian Sport Helpline offers
        confidential support 7 days a week, 8 a.m.–8 p.m. ET:{" "}
        <a className="underline underline-offset-4" href="tel:1-888-837-7678">1-888-83-SPORT</a> or{" "}
        <a className="underline underline-offset-4" href="mailto:info@abuse-free-sport.ca">info@abuse-free-sport.ca</a>.
      </p>

      {DOCS.map((g) => (
        <div key={g.group} className="mt-12">
          <SectionHeading>{g.group}</SectionHeading>
          <ul className="space-y-3">
            {g.items.map((d) => (
              <li key={d.file}>
                <a href={d.file} className="text-lg underline underline-offset-4">
                  {d.name} (PDF)
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="mt-12">
        <SectionHeading>Refund policy</SectionHeading>
        <p className="text-lg max-w-prose">
          There are no refunds within 14 days of the start of a program. However, you may find a
          sub and they can pay you for days missed. Seasonal rates are 100% refundable if
          requested at least 15 days before the location&apos;s scheduled start date. Drop-in
          payments are not refundable.
        </p>
      </div>
    </div>
  );
}
