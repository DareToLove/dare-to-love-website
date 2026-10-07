import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { SignInLogo } from "@/components/SignInLogo";
import { currentPlayer } from "@/lib/auth";
import { CODE_LENGTH, playerSignInMessage } from "@/lib/player-signin";
import { signInWithPassword } from "../actions";
import { inputCls, labelCls, sectionCls } from "@/components/form-styles";

export const metadata: Metadata = { title: "Sign in | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

/**
 * The player's front door.
 *
 * Returning members see the ordinary password form first. Account creation and
 * password recovery live on the separate sign-up page and use a numeric
 * email code, never a link.
 *
 * Nothing on this page requires an account. Registration works signed out and
 * always will - signing in is an offer, never a gate - so the page says so
 * rather than leaving somebody stuck here thinking they have to.
 */
export default async function PlayerLoginPage({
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
      <h1 className="font-display text-3xl uppercase mb-2">Member sign in</h1>
      <p className="mb-8 text-lg">
        Use your email and password to see your bookings and membership.
      </p>
      {message && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {message}
        </p>
      )}

      <form action={signInWithPassword} data-clarity-mask="true" className={`${sectionCls} space-y-6`}>
        <div>
          <label htmlFor="email" className={labelCls}>
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="password" className={labelCls}>
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className={inputCls}
          />
        </div>
        <Button type="submit" size="lg" className="w-full">Sign in</Button>
      </form>

      <div className="mt-10 border-t-2 border-ink pt-8">
        <h2 className="font-display text-2xl uppercase">New here or need a new password?</h2>
        <p className="mt-2 text-lg text-ink/70">
          Sign up with your email. We will send one {CODE_LENGTH}-digit code, never a link.
        </p>
        <Button href="/account/signup" size="lg" variant="outline" className="mt-5 w-full">
          Sign up with email code
        </Button>
      </div>

      <p className="mt-8 text-lg text-ink/70">
        You do not need an account to register.{" "}
        <a className="font-bold underline decoration-2 underline-offset-4" href="/pickleball">
          Book a night as a guest
        </a>{" "}
        any time.
      </p>
    </div>
  );
}
