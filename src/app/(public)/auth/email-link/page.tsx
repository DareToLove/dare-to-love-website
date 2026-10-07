import type { Metadata } from "next";
import Link from "next/link";
import { ClearAuthFragment } from "@/components/ClearAuthFragment";
import { SignInLogo } from "@/components/SignInLogo";
import { CODE_LENGTH } from "@/lib/player-signin";

export const metadata: Metadata = {
  title: "Request a new sign-in code | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};

/**
 * Recovery destination for Supabase's legacy magic-link email template.
 * Player authentication is code-based, so a link is never accepted as proof.
 */
export default function EmailLinkRecoveryPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <ClearAuthFragment />
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">That email link cannot be used</h1>
      <p role="alert" className="rounded-xl bg-brand-tint/40 mt-6 border-2 border-brand p-4 text-lg font-bold text-brand">
        It may have expired or already been opened. Request a new email, then enter its {CODE_LENGTH}-digit
        code on the sign-in screen.
      </p>
      <Link
        href="/account/login"
        className="mt-8 inline-flex min-h-12 w-full items-center justify-center rounded-lg border-2 border-ink bg-brand px-6 text-lg font-bold text-white"
      >
        Request a new code
      </Link>
    </div>
  );
}
