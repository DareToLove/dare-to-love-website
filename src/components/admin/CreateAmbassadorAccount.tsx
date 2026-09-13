"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/Button";
import { CopyButton } from "@/components/CopyButton";
import {
  createAmbassadorAccount,
  type AccountResult,
} from "@/app/admin/(dashboard)/ambassadors/actions";

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" disabled={pending}>
      {pending ? "Working…" : label}
    </Button>
  );
}

/**
 * The temporary password is shown once, here, to whoever pressed the button.
 * It is never emailed and never in a URL. Staff pass it on however they pass
 * things on; the account replaces it at first sign-in.
 *
 * The same button resets a lost password once the account exists: the action
 * is the same either way, only the label changes.
 */
export function CreateAmbassadorAccount({
  sessionId,
  email,
  hasAccount,
}: {
  sessionId: string;
  email: string;
  hasAccount: boolean;
}) {
  const [state, formAction] = useActionState<AccountResult, FormData>(createAmbassadorAccount, {});

  if (state.password) {
    return (
      <div role="status" className="mt-2 rounded-xl border-2 border-ink bg-court p-4 text-lg">
        <p>
          <strong>{hasAccount ? "Password reset." : "Sign-in created."}</strong> Temporary password:{" "}
          <code className="select-all font-bold">{state.password}</code>{" "}
          <CopyButton value={state.password} label="Copy" className="inline-flex" />
        </p>
        <p className="mt-1 text-ink/70">
          Send it to {email}. They sign in at /ambassador/login and set their own password. This
          is the only time it is shown.
        </p>
      </div>
    );
  }
  return (
    <form action={formAction} className="mt-2 flex flex-wrap items-center gap-3 text-lg">
      <input type="hidden" name="sessionId" value={sessionId} />
      <input type="hidden" name="email" value={email} />
      {!hasAccount && <span className="text-ink/70">Has not signed in yet.</span>}
      <SubmitButton label={hasAccount ? "Reset password" : "Create sign-in"} />
      {state.error && (
        <span role="alert" className="font-bold text-brand">
          {state.error}
        </span>
      )}
    </form>
  );
}
