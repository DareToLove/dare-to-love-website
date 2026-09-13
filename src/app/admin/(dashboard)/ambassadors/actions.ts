"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";
import { normalizeEmail } from "@/lib/member-key";
import { tempPassword } from "@/lib/temp-password";
import { planAmbassadorEdit } from "@/lib/ambassador-edit";
import {
  addAmbassador,
  getAmbassadorsForSession,
  linkAmbassadorAccount,
  removeAmbassador,
} from "@/lib/queries/ambassadors";
import {
  addToAllowlist,
  closeGate,
  openGate,
  removeFromAllowlist,
  rotateGateToken,
  setGateDropins,
  setGateLabel,
  setGateRequirements,
} from "@/lib/queries/session-access";

/**
 * Staff side of the ambassador feature: who runs which court, and which courts
 * are private.
 *
 * Opening a gate takes a location off public sale, which is a decision about
 * the club's own courts and its own money. It stays here, with staff, and is
 * deliberately not something an ambassador can do to their own session.
 *
 * The rest of what is here - the group's name, the link, the extra checks, the
 * allow list - an ambassador can also change for their own court from
 * /ambassador/[sessionId]. Staff need the same controls because most groups
 * never get as far as making an account: somebody in the office sets the court
 * up and sends the link on.
 *
 * Every action re-renders /admin/ambassadors at whatever `?session=` the form
 * was submitted from, so nothing here redirects except a refusal, which has to
 * carry a message.
 */

/** Back to the court that was being edited, with something to read. */
function fail(sessionId: string, message: string): never {
  redirect(
    `/admin/ambassadors?session=${encodeURIComponent(sessionId)}&error=${encodeURIComponent(
      message
    )}`
  );
}

export async function assignAmbassador(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (!sessionId || !email) return;

  await addAmbassador(sessionId, {
    email,
    name: String(formData.get("name") ?? ""),
    title: String(formData.get("title") ?? ""),
  });
  revalidatePath("/admin/ambassadors");
}

/**
 * Corrects one assignment's name, title, address, or any of them together.
 *
 * Which write that is depends on whether the address moved, and
 * `planAmbassadorEdit` decides - see src/lib/ambassador-edit.ts for why a move
 * onto an address already on this court is refused instead of run.
 */
export async function editAmbassador(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const oldEmail = String(formData.get("oldEmail") ?? "").trim();
  const email = String(formData.get("email") ?? "");
  const name = String(formData.get("name") ?? "");
  const title = String(formData.get("title") ?? "");
  if (!sessionId || !oldEmail) return;

  const assigned = (await getAmbassadorsForSession(sessionId)).map((a) => a.email);
  const plan = planAmbassadorEdit({ oldEmail, newEmail: email, name, assigned });
  if (plan.kind === "refused") fail(sessionId, plan.reason);

  // The new row goes in first. If the second write fails, the court is left
  // with a duplicate somebody can see and remove, rather than with nobody
  // running it. A move cannot collide - the plan already checked that.
  //
  // The moved row starts with no Supabase account: a different address is a
  // different sign-in, and the two meet again at that person's next sign-in,
  // exactly as they did the first time.
  await addAmbassador(sessionId, { email, name, title });
  if (plan.kind === "move") await removeAmbassador(sessionId, oldEmail);
  revalidatePath("/admin/ambassadors");
}

export async function unassignAmbassador(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (!sessionId || !email) return;

  await removeAmbassador(sessionId, email);
  revalidatePath("/admin/ambassadors");
}

/** Makes a session private. Idempotent: it will not mint a second link. */
export async function makePrivate(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  await openGate(sessionId, String(formData.get("label") ?? ""));
  revalidatePath("/admin/ambassadors");
}

/**
 * Puts a session back on public sale.
 *
 * The allow list goes with it, and the link stops working - so the group is not
 * left with a link that silently does nothing. If the session is still marked
 * `full`, it goes back to being closed to everybody, which is where it was
 * before anyone made it private.
 */
export async function makePublic(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  await closeGate(sessionId);
  revalidatePath("/admin/ambassadors");
}

/** Renames the group on a court that is already private. */
export async function renameGroup(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  await setGateLabel(sessionId, String(formData.get("label") ?? ""));
  revalidatePath("/admin/ambassadors");
}

/** The two extra checks. Both off is the ordinary case: the link is enough. */
export async function setGateOptions(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  await setGateRequirements(sessionId, {
    // An unchecked checkbox sends nothing at all, which is the "off" case.
    requireSignIn: formData.get("requireSignIn") !== null,
    requireAllowlist: formData.get("requireAllowlist") !== null,
  });
  // Selling drop-ins on a private court is the club's call, not the group's,
  // which is why this checkbox is here and not on /ambassador.
  await setGateDropins(sessionId, formData.get("allowDropins") !== null);
  revalidatePath("/admin/ambassadors");
  // The finder cards carry the answer.
  revalidatePath("/pickleball");
  revalidatePath("/basketball");
  revalidatePath("/group-booking");
}

/**
 * Issues a new link. Every copy of the old one stops working at once, which is
 * the point: it is what to do when a link has gone somewhere it should not.
 */
export async function replaceGateLink(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  await rotateGateToken(sessionId);
  revalidatePath("/admin/ambassadors");
}

export async function allowEmail(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  await addToAllowlist(sessionId, String(formData.get("email") ?? ""));
  revalidatePath("/admin/ambassadors");
}

export async function disallowEmail(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (!sessionId || !email) return;

  await removeFromAllowlist(sessionId, email);
  revalidatePath("/admin/ambassadors");
}

export interface AccountResult {
  password?: string;
  error?: string;
}

/** The existing Supabase account on this address, or null. There is no lookup by email. */
async function existingUserId(db: ReturnType<typeof getSupabaseAdmin>, email: string) {
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 1000) return null;
  }
}

/**
 * Makes the ambassador's sign-in from the admin page, the way
 * `npm run create-user -- <email> --role ambassador` does from a terminal.
 *
 * Returns the temporary password to the form rather than redirecting with it:
 * a password in a query string lands in browser history and request logs.
 * Staff pass it on themselves; the account demands a new one at first sign-in.
 *
 * An address that already has a player account is promoted, same as the
 * script. A staff or partner account is refused: turning Lillian into an
 * ambassador by typo is the one mistake this must not make.
 */
export async function createAmbassadorAccount(
  _prev: AccountResult,
  formData: FormData
): Promise<AccountResult> {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!sessionId || !email) return { error: "No address." };

  const db = getSupabaseAdmin();
  const password = tempPassword();
  const { data } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { must_change_password: true },
  });
  let userId = data.user?.id;
  if (!userId) {
    const existing = await existingUserId(db, email);
    if (!existing) return { error: "Supabase would not create the account." };
    const { data: profile } = await db
      .from("profiles")
      .select("role")
      .eq("user_id", existing)
      .maybeSingle();
    if (profile && profile.role !== "player" && profile.role !== "ambassador") {
      return { error: `That address is already a ${profile.role} account.` };
    }
    const { error } = await db.auth.admin.updateUserById(existing, {
      password,
      app_metadata: { must_change_password: true },
    });
    if (error) return { error: error.message };
    userId = existing;
  }
  const { error: pErr } = await db
    .from("profiles")
    .upsert({ user_id: userId, role: "ambassador" }, { onConflict: "user_id" });
  if (pErr) return { error: pErr.message };

  await linkAmbassadorAccount(userId, email);
  // No revalidatePath here on purpose: the page only renders this form while
  // the assignment has no account, so a refresh would unmount it and take the
  // password with it before anybody could read it. The next load is fresh anyway.
  return { password };
}
