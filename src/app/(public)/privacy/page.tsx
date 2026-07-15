import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy | DARE to LOVE Sports Club" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-8">Privacy Policy</h1>
      <div className="space-y-6 text-lg max-w-prose leading-relaxed">
        <p>
          This site is operated by DARE to LOVE Sports Club at daretolovesports.ca. We collect
          only the information needed to run our programs.
        </p>
        <p>
          <strong>Registration data.</strong> When you register we collect your name, email,
          phone number, age bracket and skill level. We use it to run the program you signed up
          for: confirming your spot, telling you about schedule changes, and keeping attendance.
        </p>
        <p>
          <strong>Payments.</strong> Card payments are processed by Stripe; we never see or store
          your card number. E-transfer payments are matched using a reference code.
        </p>
        <p>
          <strong>What we don&apos;t do.</strong> We don&apos;t sell your information, and we
          don&apos;t share it with anyone outside the club and its program partners.
        </p>
        <p>
          <strong>Your rights.</strong> You can ask us to export or delete your personal data at
          any time, except information we must keep for legal or administrative reasons. Email{" "}
          <a className="underline underline-offset-4" href="mailto:daretolovesportsclub@yahoo.com">
            daretolovesportsclub@yahoo.com
          </a>.
        </p>
      </div>
    </div>
  );
}
