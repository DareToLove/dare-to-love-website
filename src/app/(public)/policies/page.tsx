import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Policies",
  description:
    "The club's code of conduct, ethics, safe sport and privacy documents, all downloadable as PDFs.",
  path: "/policies",
  image: "/og/policies.jpg",
  imageAlt: "Basketballs on a community gym floor",
});

const DOCS: { group: string; items: { name: string; file: string }[] }[] = [
  { group: "Conduct & Ethics", items: [
    { name: "DARE Code of Conduct Policy", file: "/policies/Code-of-Conduct-DARE-to-LOVE-Sports-Club-as-of-Jan.-2023.pdf" },
    { name: "NCCP Code of Ethics", file: "/policies/NCCP-Code-of-Ethics_V6.1_2020_-ENG.pdf" },
  ] },
  { group: "Athlete Protection", items: [
    { name: "Athlete Protection Guidelines 1.1.2", file: "/policies/1.1.2-Athlete-Protection-Guidelines.pdf" },
    { name: "Athlete Protection Guidelines 1.1.2A", file: "/policies/1.1.2A-Athlete-Protection-Guidelines.pdf" },
    { name: "Background Screening Policy (2024, revised)", file: "/policies/Background_Screening_Policy_2024_REVISED.pdf" },
  ] },
  { group: "Safety & Health", items: [
    { name: "Concussion Policy", file: "/policies/Concussion_Policy.pdf" },
    { name: "Emergency Action Plan", file: "/policies/Emergency_Action_Plan.pdf" },
  ] },
  { group: "Organization", items: [
    { name: "DARE to LOVE Sports Club Bylaws", file: "/policies/By-Laws_DARE_to_LOVE_Sports_Club.pdf" },
    { name: "Canada Basketball EDI Pledge", file: "/policies/Canada_Basketball_-EDI_-Pledge.pdf" },
    { name: "Canada Basketball Verification Program Standards", file: "/policies/Canada_Basketball_Verification_Program_Standards.pdf" },
  ] },
];

export default function PoliciesPage() {
  return (
    <>
      <Breadcrumbs trail={[{ name: "Policies", href: "/policies" }]} />
      <PageHero
        eyebrow="Safe · Open · Accountable"
        title="Club policies"
        intro="Clear standards help everyone feel safe, respected, and ready to participate."
        image="/images/basketball-scotiabank-arena.jpg"
        imageAlt="A basketball arena filled with fans"
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-2xl border-2 border-black bg-sun p-7 md:p-9">
            <p className="eyebrow">Our Rule of Two</p>
            <p className="mt-3 max-w-4xl text-xl">All interactions and communications take place in open, observable, and justifiable settings.</p>
            <p className="mt-4 max-w-4xl text-lg">For confidential support related to harassment, abuse, or discrimination, contact the Canadian Sport Helpline at <a className="font-bold underline" href="tel:1-888-837-7678">1-888-83-SPORT</a> or <a className="font-bold underline" href="mailto:info@abuse-free-sport.ca">info@abuse-free-sport.ca</a>.</p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {DOCS.map((group) => (
              <section key={group.group} className="rounded-xl border-2 border-ink bg-white p-6">
                <h2 className="font-display text-2xl uppercase">{group.group}</h2>
                <ul className="mt-5 space-y-3">
                  {group.items.map((document) => <li key={document.file}><a href={document.file} className="font-semibold underline decoration-2 underline-offset-4">{document.name} <span className="text-brand">PDF ↗</span></a></li>)}
                </ul>
              </section>
            ))}
          </div>
          <section className="mt-10 rounded-xl border-2 border-ink bg-brand-tint p-7">
            <h2 className="font-display text-2xl uppercase">Refund policy</h2>
            <p className="mt-4 max-w-4xl text-lg">There are no refunds within 14 days of a program’s start. Seasonal rates are refundable, less a $15 administration fee, when requested at least 15 days before the location’s scheduled start date. Drop-in payments are not refundable, but with 15 or more days’ notice a drop-in can be moved to another date or location.</p>
            <p className="mt-4">
              <a href="/policies/Refund-Policy-2026-Summer-Camp.pdf" className="font-semibold underline decoration-2 underline-offset-4">
                2026 Summer Camp refund policy <span className="text-brand">PDF ↗</span>
              </a>
            </p>
          </section>
        </div>
      </section>
    </>
  );
}
