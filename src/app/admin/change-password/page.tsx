import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { Button } from "@/components/Button";
import { SignInLogo } from "@/components/SignInLogo";
import { setPassword } from "./actions";

export const metadata: Metadata = { title: "Set a new password | DARE to LOVE Sports Club" };

const ERRORS: Record<string, string> = {
  short: "Please use at least 8 characters.",
  mismatch: "The two passwords don’t match.",
  weak: "That password was rejected. Try a longer, less common one.",
  save: "Your password changed, but sign-in setup could not be completed. Please submit it once more.",
};

export default async function ChangePasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Must be signed in through the password flow. An emailed player code can
  // create a valid Supabase session, but it must not open this reset form for a
  // privileged address.
  const user = await currentUser();
  if (!user || user.role === "player") redirect("/admin/login");

  const { error } = await searchParams;
  const message = error ? ERRORS[error] ?? "Something went wrong. Please try again." : null;

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <SignInLogo />
      <h1 className="font-display text-3xl uppercase mb-2">Set a new password</h1>
      <p className="mb-8 text-lg">
        Your account was created with a temporary password. Choose a new one to finish signing in.
      </p>
      {message && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
          {message}
        </p>
      )}
      <form action={setPassword} className="space-y-6">
        <div>
          <label htmlFor="password" className="block font-bold text-lg mb-1">New password</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password"
            className="w-full min-h-12 border-2 border-ink px-4 text-lg" />
        </div>
        <div>
          <label htmlFor="confirm" className="block font-bold text-lg mb-1">Confirm new password</label>
          <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password"
            className="w-full min-h-12 border-2 border-ink px-4 text-lg" />
        </div>
        <Button type="submit" size="lg" className="w-full">Save and continue</Button>
      </form>
    </div>
  );
}
