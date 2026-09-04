"use client";

import { useSyncExternalStore } from "react";
import { Button } from "./Button";
import { accountLink, hasAccountHint } from "@/lib/account-hint";

/**
 * The account door, labelled for whoever is standing at it.
 *
 * Signed in, it reads "My Account" and goes straight to /account. Otherwise it
 * reads "Login" and goes to the sign-in page, which creates the account on
 * first use, so one button still covers both.
 *
 * The state is read from a display-only cookie after hydration rather than from
 * the session on the server. See src/lib/account-hint.ts for why: the session
 * cookie is httpOnly and staying that way, and reading it here would make nine
 * prerendered public pages render per request to change one word.
 *
 * The first paint therefore says "Login" for everybody, including a signed-in
 * player, for the instant before hydration. That is the cost of keeping the
 * page static, and it is paid by the label only: the destination is right
 * either way, because /account/login sends a signed-in player on to /account
 * and /account sends everybody else back to the door.
 */
export function AccountButton({
  size = "md",
  className,
}: {
  size?: "md" | "lg";
  className?: string;
}) {
  // useSyncExternalStore rather than an effect: the cookie is external state,
  // and this is the hook that exists for reading it without a second render
  // pass. The server snapshot is false so the prerendered HTML matches what the
  // first client render produces; nothing subscribes, because a cookie does not
  // announce changes and a sign-in reloads the page anyway.
  const signedIn = useSyncExternalStore(
    () => () => {},
    () => hasAccountHint(document.cookie),
    () => false
  );

  const link = accountLink(signedIn);

  return (
    <Button href={link.href} size={size} className={className}>
      {link.label}
    </Button>
  );
}
