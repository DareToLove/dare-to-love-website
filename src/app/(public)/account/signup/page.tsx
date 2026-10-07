import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { Turnstile } from "@/components/Turnstile";
import { SignInLogo } from "@/components/SignInLogo";
import { currentPlayer } from "@/lib/auth";
import { CODE_LENGTH, playerSignInMessage } from "@/lib/player-signin";
import { sendCode } from "../actions";
import { inputCls, labelCls, sectionCls } from "@/components/form-styles";

export const metadata: Metadata = { title: "Sign up | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function PlayerSignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; wait?: string }>;
}) {
  if (await currentPlayer()) redirect("/account");
  const { error, wait } = await searchParams;
  const message = playerSignInMessage(error, wait);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">Create your account</h1>
      <p className="mb-8 text-lg">
        Enter the email you use for bookings. We will send a {CODE_LENGTH}-digit code. There is no
        email link to click.
      </p>
      {message && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand p-4 text-lg font-bold text-brand">
          {message}
        </p>
      )}
      <form action={sendCode} data-clarity-mask="true" className={`${sectionCls} space-y-6`}>
        <input type="hidden" name="source" value="signup" />
        <div>
          <label htmlFor="email" className={labelCls}>Your email</label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className={inputCls}
          />
        </div>
        <Turnstile />
        <Button type="submit" size="lg" className="w-full">Email me a code</Button>
      </form>
      <p className="mt-8 text-lg text-ink/70">
        Already have a password?{" "}
        <a className="font-bold underline decoration-2 underline-offset-4" href="/account/login">
          Sign in
        </a>
        .
      </p>
    </div>
  );
}
