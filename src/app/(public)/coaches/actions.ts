"use server";

import { redirect } from "next/navigation";
import { currentPlayer } from "@/lib/auth";
import { getPlayerProfile } from "@/lib/queries/player-profile";
import { submitReview } from "@/lib/queries/coaches";

/**
 * A signed-in player's review of a coach, held for admin before it is shown.
 *
 * Signed in only: the name on the review is the account's, not a text box, so
 * a review cannot be signed with somebody else's name, and one address gets one
 * review per coach. Anyone can read the page; only members can write on it.
 */
export async function leaveReview(formData: FormData) {
  const coachId = String(formData.get("coachId") ?? "");
  const rating = Number(formData.get("rating"));
  const body = String(formData.get("body") ?? "").trim();
  const anchor = `#coach-${coachId}`;

  const player = await currentPlayer();
  if (!player) redirect("/account/login");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    redirect(`/coaches?error=rating${anchor}`);
  }

  const profile = await getPlayerProfile(player.email);
  const authorName =
    `${profile?.firstName ?? ""} ${profile?.lastName ?? ""}`.trim() || player.email.split("@")[0];

  await submitReview({ coachId, rating, body, authorName, authorEmail: player.email });
  redirect(`/coaches?sent=1${anchor}`);
}
