import type { Metadata } from "next";
import { signIn } from "./actions";
import { Button } from "@/components/Button";
import { retryMessageFromParam } from "@/lib/rate-limit";
import { SignInLogo } from "@/components/SignInLogo";

// Staff-only, reachable by typing the URL. The role check in signInAs() is the
// actual control; noindex just keeps the page out of search results.
export const metadata: Metadata = {
  title: "Staff sign in | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; wait?: string }>;
}) {
  const { error, wait } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-8">Staff sign in</h1>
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
    </div>
  );
}
