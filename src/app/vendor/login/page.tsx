import type { Metadata } from "next";
import { signIn } from "./actions";
import { Button } from "@/components/Button";
import { retryMessageFromParam } from "@/lib/rate-limit";
import { SignInLogo } from "@/components/SignInLogo";

export const metadata: Metadata = { title: "Partner sign in | DARE to LOVE Sports Club" };

export default async function VendorLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; wait?: string }>;
}) {
  const { error, wait } = await searchParams;
  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">Partner sign in</h1>
      {/* PARTNERS PAGE OFF - this line linked to /partners, now a 404. */}
      <p className="mb-8 text-lg">
        For businesses partnered with the club. Manage the posts that appear on our public
        Partners page.
      </p>
      {error && (
        <p role="alert" className="mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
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
      {/* PARTNERS PAGE OFF - applications are closed, so this pointed at a 404:
      <p className="mt-8 text-lg">
        Not a partner yet?{" "}
        <Link href="/partners/join" className="font-bold underline decoration-2 underline-offset-4">
          Apply to join
        </Link>
      </p> */}
    </div>
  );
}
