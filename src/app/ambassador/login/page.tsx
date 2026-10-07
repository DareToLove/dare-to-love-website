import type { Metadata } from "next";
import { signIn } from "./actions";
import { Button } from "@/components/Button";
import { retryMessageFromParam } from "@/lib/rate-limit";
import { SignInLogo } from "@/components/SignInLogo";

export const metadata: Metadata = { title: "Ambassador sign in | DARE to LOVE Sports Club" };

export default async function AmbassadorLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; wait?: string }>;
}) {
  const { error, wait } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">Ambassador sign in</h1>
      <p className="mb-8 text-lg">
        For the people who arrange a court for their group. See who is coming, take the register,
        and share your group&rsquo;s sign-up link.
      </p>
      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {/* Throttling says nothing a guesser could use: the same wait is
              quoted whether or not the account exists. */}
          {error === "throttled"
            ? retryMessageFromParam(wait)
            : "Wrong email or password. Please try again."}
        </p>
      )}
      <form action={signIn} className="space-y-6">
        <div>
          <label htmlFor="email" className="block font-bold text-lg mb-1">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email"
            className="w-full min-h-12 border-2 border-ink px-4 text-lg" />
        </div>
        <div>
          <label htmlFor="password" className="block font-bold text-lg mb-1">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password"
            className="w-full min-h-12 border-2 border-ink px-4 text-lg" />
        </div>
        <Button type="submit" size="lg" className="w-full">Sign in</Button>
      </form>
      <p className="mt-8 text-lg">
        The club sets these accounts up. If you arrange a court and do not have one, ask the
        office and they will make you one.
      </p>
    </div>
  );
}
