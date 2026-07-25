"use server";

import { redirect } from "next/navigation";
import { currentUser, getSupabaseServer, loginPathFor } from "./auth";

/**
 * Shared by both dashboards: the role decides which sign-in page you land back
 * on, so a vendor is never dropped on the staff login. Read the role before
 * signing out — afterwards there is no session left to read it from.
 */
export async function signOut() {
  const u = await currentUser();
  const back = loginPathFor(u?.role ?? "admin");
  const supa = await getSupabaseServer();
  await supa.auth.signOut();
  redirect(back);
}
