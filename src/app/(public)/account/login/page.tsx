import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { SignInLogo } from "@/components/SignInLogo";
import { currentPlayer } from "@/lib/auth";
import { playerSignInMessage } from "@/lib/player-signin";
import { sendCode, signInWithPassword } from "../actions";

export const metadata: Metadata = { title: "Sign in | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

/**
 * The player's front door.
 *
 * A code by email is the way in, because it is the way that cannot be
 * forgotten. The password box below it is for the handful of people who book
 * often enough to resent the trip to their inbox; nobody has to have one.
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
  const inputCls = "w-full min-h-12 border-2 border-ink px-4 text-lg";

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">Sign in</h1>
      <p className="mb-8 text-lg">
        See what you have booked, and skip retyping your details next time.
      </p>
      {message && (
        <p role="alert" className="mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {message}
        </p>
      )}

      {/* data-clarity-mask: session replay must never capture a player's email
          address or password. Keep it on any replacement. */}
      <form action={sendCode} data-clarity-mask="true" className="space-y-6">
        <div>
          <label htmlFor="email" className="block font-bold text-lg mb-1">
            Your email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className={inputCls}
          />
          <p className="mt-2 text-lg text-ink/70">
            Use the address you book with. We will email you a 6-digit code.
          </p>
        </div>
        <Button type="submit" size="lg" className="w-full">
          Email me a code
        </Button>
      </form>

      <details className="mt-8 border-2 border-ink p-4">
        <summary className="cursor-pointer font-bold text-lg">
          I have a password
        </summary>
        <form action={signInWithPassword} data-clarity-mask="true" className="mt-4 space-y-4">
          <div>
            <label htmlFor="pwEmail" className="block font-bold text-lg mb-1">
              Email
            </label>
            <input
              id="pwEmail"
              name="email"
              type="email"
              required
              autoComplete="email"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="password" className="block font-bold text-lg mb-1">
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
          <Button type="submit" size="lg" variant="outline" className="w-full">
            Sign in with password
          </Button>
        </form>
      </details>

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
