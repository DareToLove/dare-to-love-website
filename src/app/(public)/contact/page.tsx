import type { Metadata } from "next";
// PARTNERS PAGE OFF - Link was only used by the partner-application line below.
// import Link from "next/link";
import { Button } from "@/components/Button";
import { PageHero } from "@/components/PageHero";

export const metadata: Metadata = { title: "Contact Us | DARE to LOVE Sports Club" };

const SOCIALS = [
  {
    name: "Facebook",
    href: "https://www.facebook.com/daretolovesports/",
    path: "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z",
  },
  {
    name: "Instagram",
    href: "https://www.instagram.com/daretolovesportsclub/",
    path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z",
  },
  {
    name: "YouTube",
    href: "https://www.youtube.com/@DAREtoLOVESportsFaithOverFear",
    path: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
  },
];

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Questions are welcome"
        title="Let’s talk sports"
        intro="Need help choosing a program, finding a court, or completing a registration? Reach out and we’ll point you in the right direction."
        image="/images/pickleball-friends.jpg"
        imageAlt="People enjoying a game of pickleball on an outdoor court"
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
            <p className="mt-4 text-lg">Text <strong>416-712-9992</strong>. This number receives text messages only.</p>
            <div className="mt-7"><Button href="sms:4167129992" variant="dark" size="lg">Text 416-712-9992</Button></div>
          </div>
          <div className="rounded-2xl border-2 border-ink bg-white p-7 md:col-span-2 md:p-9">
            <div className="grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
              <div><p className="eyebrow text-brand">Follow the action</p><h2 className="mt-2 font-display text-3xl uppercase">Keep up with the club</h2></div>
              <ul className="flex flex-wrap gap-3">
                {SOCIALS.map((s) => (
                  <li key={s.name}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${s.name} (opens in a new tab)`}
                      className="flex min-h-14 min-w-14 items-center justify-center rounded-lg border-2 border-ink bg-white text-ink transition-colors hover:bg-ink hover:text-white focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
                    >
                      <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">
                        <path d={s.path} />
                      </svg>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            {/* PARTNERS PAGE OFF - applications are closed for now:
            <p className="mt-7 text-lg">
              Reaching out about your business? Interested in becoming a partner?{" "}
              <Link href="/partners/join" className="font-bold underline decoration-2 underline-offset-4">
                Join our application
              </Link>{" "}
              instead &mdash; it goes straight to the person who reviews them.
            </p> */}
          </div>
        </div>
      </section>
    </>
  );
}
