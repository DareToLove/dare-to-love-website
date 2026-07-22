import type { Metadata } from "next";
import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = { title: "Contact Us | DARE to LOVE Sports Club" };

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Questions are welcome"
        title="Let’s talk sports"
        intro="Need help choosing a program, finding a court, or completing a registration? Reach out and we’ll point you in the right direction."
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-2">
          <div className="rounded-2xl border-2 border-black bg-sun p-7 md:p-9">
            <p className="eyebrow">Best for details</p>
            <h2 className="mt-3 font-display text-3xl uppercase">Send an email</h2>
            <p className="mt-4 text-lg">Tell us which program or location you’re asking about and we’ll get back to you.</p>
            <div className="mt-7"><Button href="mailto:daretolovesportsclub@yahoo.com" variant="dark" size="lg">Email the club</Button></div>
          </div>
          <div className="rounded-2xl border-2 border-ink bg-brand-tint p-7 md:p-9">
            <p className="eyebrow">Best for a quick question</p>
            <h2 className="mt-3 font-display text-3xl uppercase">Send a text</h2>
            <p className="mt-4 text-lg">Text <strong>XXX-XXX-XXXX</strong>. This number receives text messages only.</p>
            <div className="mt-7"><Button href="sms:XXXXXXXXXX" variant="dark" size="lg">Text XXX-XXX-XXXX</Button></div>
          </div>
          <div className="rounded-2xl border-2 border-ink bg-white p-7 md:col-span-2 md:p-9">
            <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
              <div><p className="eyebrow text-brand">Follow the action</p><h2 className="mt-2 font-display text-3xl uppercase">Keep up with the club</h2></div>
              <ul className="flex flex-wrap gap-3">
                <li><Button href="https://www.facebook.com/daretolovesports/" variant="outline">Facebook</Button></li>
                <li><Button href="https://www.instagram.com/daretolovesportsclub/" variant="outline">Instagram</Button></li>
                <li><Button href="https://www.youtube.com/@DAREtoLOVESportsFaithOverFear" variant="outline">YouTube</Button></li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
