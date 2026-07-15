import type { Metadata } from "next";
import { Button } from "@/components/Button";

export const metadata: Metadata = { title: "Contact Us | DARE to LOVE Sports Club" };

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-8">Contact Us</h1>
      <p className="text-xl max-w-prose">
        Questions about a program, a registration, or anything else — reach out any time.
      </p>
      <div className="mt-10 grid gap-4 max-w-md">
        <Button href="mailto:daretolovesportsclub@yahoo.com" size="lg" className="w-full">
          Email daretolovesportsclub@yahoo.com
        </Button>
        <Button href="sms:4167129992" variant="outline" size="lg" className="w-full">
          Text 416-712-9992
        </Button>
        <p className="text-lg text-center">Phone number is <strong>text only</strong>.</p>
      </div>
      <div className="mt-12">
        <h2 className="font-bold text-2xl mb-3">Follow us</h2>
        <ul className="space-y-2 text-lg">
          <li><a className="underline underline-offset-4" href="https://www.facebook.com/daretolovesports/">Facebook — daretolovesports</a></li>
          <li><a className="underline underline-offset-4" href="https://www.instagram.com/daretolovesportsclub/">Instagram — daretolovesportsclub</a></li>
          <li><a className="underline underline-offset-4" href="https://www.youtube.com/@DAREtoLOVESportsFaithOverFear">YouTube — DARE to LOVE Sports</a></li>
        </ul>
      </div>
    </div>
  );
}
