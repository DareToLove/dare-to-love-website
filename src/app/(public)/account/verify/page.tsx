import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Button } from "@/components/Button";
import { SignInLogo } from "@/components/SignInLogo";
import { currentPlayer } from "@/lib/auth";
import { CODE_LENGTH, playerSignInMessage } from "@/lib/player-signin";
import { sendCode, verifyCode } from "../actions";
import { inputCls, labelCls, sectionCls } from "@/components/form-styles";

export const metadata: Metadata = {
  title: "Enter your code | DARE to LOVE Sports Club",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/**
 * Step two: the six digits from the email.
 *
 * The address rides in the query string so a player who mistypes the code is
 * one field away from trying again rather than starting over. It is not a
 * secret - it is the address they just typed - and it is never treated as
 * proof of anything: the code is what Supabase checks.
 *
 * Reached whether or not the address has ever booked, and whether or not the
 * send succeeded, so this page never becomes a way of asking who plays here.
 */
export default async function VerifyCodePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string; wait?: string }>;
}) {
  if (await currentPlayer()) redirect("/account");
  const { email, error, wait } = await searchParams;
  const address = (email ?? "").trim();
  if (!address) redirect("/account/login");
  const message = playerSignInMessage(error, wait);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">Enter your code</h1>
      <p className="mb-8 text-lg">
        If <strong className="break-words">{address}</strong> is ready to go, a {CODE_LENGTH}-digit
        code is on its way. It can take a minute, and it sometimes lands in junk mail.
      </p>
      {message && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {message}
        </p>
      )}

      {error === "staff" && (
        <p className="mb-6 text-lg">
          <a
            className="font-bold underline decoration-2 underline-offset-4"
            href="/admin/login"
          >
            Staff sign-in
          </a>{" "}
          &middot;{" "}
          <a
            className="font-bold underline decoration-2 underline-offset-4"
            href="/vendor/login"
          >
            Partner sign-in
          </a>
        </p>
      )}

      <form action={verifyCode} data-clarity-mask="true" className={`${sectionCls} space-y-6`}>
        <input type="hidden" name="email" value={address} />
        <div>
          <label htmlFor="code" className={labelCls}>
            {CODE_LENGTH}-digit code
          </label>
          <input
            id="code"
            name="code"
            required
            // Numeric keypad on a phone, and the browser's own autofill for the
            // code it just saw arrive by email.
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={CODE_LENGTH + 2}
            placeholder="12345678"
            className={`${inputCls} text-2xl tracking-[0.4em]`}
          />
        </div>
        <Button type="submit" size="lg" className="w-full">
          Sign in
        </Button>
      </form>

      <form action={sendCode} className="mt-8">
        <input type="hidden" name="email" value={address} />
        <input type="hidden" name="source" value="verify" />
        <Button type="submit" size="lg" variant="outline" className="w-full">
          Send me a new code
        </Button>
      </form>

      <p className="mt-8 text-lg text-ink/70">
        Wrong address?{" "}
        <a className="font-bold underline decoration-2 underline-offset-4" href="/account/signup">
          Start again
        </a>
        .
      </p>
    </div>
  );
}
