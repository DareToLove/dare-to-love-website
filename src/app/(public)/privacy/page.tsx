import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Privacy Policy",
  description:
    "What the club collects when you register, what it is used for, and what we never do with it. In plain language.",
  path: "/privacy",
  image: "/og/policies.jpg",
  imageAlt: "Basketballs on a community gym floor",
});

const ITEMS = [
  ["What we collect", "When you register, we collect your name, email, phone number, age bracket, and skill level."],
  ["How we use it", "We use your information to confirm your spot, communicate schedule changes, and safely run attendance."],
  ["How payments work", "Stripe processes card payments; we never see or store your card number. E-transfers are matched to your registration using a reference code."],
  ["What we never do", "We do not sell your information or share it outside the club and the partners needed to deliver your program."],
  // Added when the "who's playing" list went in. A new use of personal data has
  // to be stated here before it appears anywhere else on the site - and stated
  // in the terms the page already uses, including where the opt-out lives.
  ["Seeing who else is playing", "So you know who you will be playing with, members signed in to a club account can see who has booked an upcoming night. That list shows a first name and last initial only (“Jane D.”), never an email address or phone number, and it is never shown to visitors who are not signed in. You can keep your name off it at any time from your account page."],
  ["How we improve the site", "We use Microsoft Clarity and Google Analytics to see which parts of the site people use and where they get stuck. Between them they record clicks, scrolling and which pages get visited on our public pages. What you type into a form is hidden from them, your IP address is shortened before Google stores it, and neither one runs on your account pages, the sign-in pages or your registration confirmation."],
  // Added with the contact form. A question sent through the site is a new
  // route for personal data into the club, so it is described here in the same
  // terms as everything else - including the part people actually want to know,
  // which is that it is not added to a mailing list.
  ["Questions you send us", "When you use the contact form we email your name, address, phone number if you gave one, and your message to the club, and send you a copy. It is not stored in a database here and it is not added to any mailing list; it lives in the club's inbox alongside every other email they answer."],
  ["Unfinished partner applications", "If a business starts our partner application and doesn't finish, we keep the details entered for 30 days so we can follow up, then delete them automatically. Passwords are never kept this way."],
];

export default function PrivacyPage() {
  return (
    <>
      <Breadcrumbs trail={[{ name: "Privacy Policy", href: "/privacy" }]} />
      <PageHero
        eyebrow="Plain-language privacy"
        title="Your information stays yours"
        intro="We collect only what we need to run your program, keep you informed, and manage your registration."
        image="/images/basketball-players.jpg"
        imageAlt="Young basketball players during a game"
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-5xl">
          <div className="grid gap-5 md:grid-cols-2">
            {ITEMS.map(([title, body]) => (
              <section key={title} className="rounded-xl border-2 border-ink bg-white p-7">
                <h2 className="font-display text-2xl uppercase">{title}</h2>
                <p className="mt-4 text-lg">{body}</p>
              </section>
            ))}
          </div>
          <div className="mt-8 rounded-xl border-2 border-black bg-sun p-7">
            <h2 className="font-display text-2xl uppercase">Your rights</h2>
            <p className="mt-4 text-lg">You can ask us to export or delete your personal data at any time, except information we must keep for legal or administrative reasons. Email <a className="font-bold underline break-words" href="mailto:daretolovesportsclub@yahoo.com">daretolovesportsclub@yahoo.com</a>.</p>
          </div>
        </div>
      </section>
    </>
  );
}
