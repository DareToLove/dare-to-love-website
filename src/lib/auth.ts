import "server-only";
import { cookies, headers } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { redirect } from "next/navigation";
import { getSupabaseAdmin } from "./db/server";
import { one } from "./db/mysql";
import type { VendorStatus } from "./db/types";
import { RATE_LIMITS, clientIp } from "./rate-limit";
import { hitRateLimit } from "./queries/rate-limit";
import { recordSecurityEvent } from "./queries/security-events";
import { isAmbassadorFor, linkAmbassadorAccount } from "./queries/ambassadors";
import { canActAs, homePathFor, isRole, loginPathFor, ROLES, type Role } from "./roles";
import { isCodeShaped, normalizeCode } from "./player-signin";
import { authenticationMethodsAllowRole } from "./auth-method";
import { issuePlayerEmailCode } from "./player-email-code";
import { ACCOUNT_HINT_COOKIE, ACCOUNT_HINT_MAX_AGE_SECONDS } from "./account-hint";

export async function getSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      /**
       * Pinned rather than left to the library's defaults, because these are the
       * flags on the staff session cookie and they are the whole of its
       * protection. Nothing in this app reads Supabase from the browser - there
       * is no createBrowserClient anywhere - so httpOnly costs nothing and takes
       * the session out of reach of any script that ever lands on the page.
       * sameSite lax keeps it off cross-site requests while still surviving the
       * return trip from Stripe.
       */
      cookieOptions: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component render, safe to ignore; the
            // session refresh will happen in a server action instead.
          }
        },
      },
    }
  );
}

/**
 * The role and its two routing decisions live in src/lib/roles.ts, which is not
 * `server-only` and therefore has a sibling test. They are re-exported here so
 * every existing caller still imports them from the same place.
 */
export { homePathFor, isRole, loginPathFor, ROLES };
export type { Role };

export async function currentUser(): Promise<{
  userId: string;
  role: Role;
  mustChangePassword: boolean;
  email: string | null;
} | null> {
  try {
    const supa = await getSupabaseServer();
    const {
      data: { user },
    } = await supa.auth.getUser();
    if (!user) return null;
    const { data } = await getSupabaseAdmin()
      .from("profiles")
      .select("role")
      .eq("user_id", user.id)
      .single();
    // A signed-in Supabase user with no profile row is a player who has just
    // been created and whose role has not landed yet, or a row that was
    // deleted. Either way they are a player: the lowest of the three, holding
    // nothing but their own bookings. Staff and partner rows are written by an
    // administrator and never inferred here.
    let role = data && isRole(String(data.role)) ? (data.role as Role) : "player";
    if (role !== "player") {
      // Email OTP is intentionally available to players, but Supabase will also
      // issue one for an existing staff address. Privileged sessions must prove
      // they came through the password door, including tokens minted by calling
      // Supabase directly instead of using this application's sign-in form.
      const { data: assurance, error: assuranceError } =
        await supa.auth.mfa.getAuthenticatorAssuranceLevel();
      if (
        assuranceError ||
        !assurance ||
        !authenticationMethodsAllowRole(role, assurance.currentAuthenticationMethods)
      ) {
        // An ambassador is a member too (see canActAs). Signed in with an
        // emailed code they get the member pages and nothing more; the
        // ambassador portal still needs the password door.
        if (role !== "ambassador" || assuranceError || !assurance) return null;
        role = "player";
      }
    }
    return {
      userId: user.id,
      role,
      mustChangePassword: user.app_metadata?.must_change_password === true,
      email: user.email ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Redirects to login unless a user with the given role is signed in. Accounts
 * created with a temporary password carry a `must_change_password` flag and are
 * sent to set a new one before they can reach any protected page.
 */
export async function requireRole(role: Role): Promise<{ userId: string; email: string | null }> {
  const u = await currentUser();
  if (!u || !canActAs(u.role, role)) redirect(loginPathFor(role));
  // Only staff and partner accounts are ever issued a temporary password, and
  // /admin/change-password is a staff page. A player has no password at all
  // unless they choose to set one, so sending them there would be a dead end.
  if (u.mustChangePassword && role !== "player") redirect("/admin/change-password");
  return { userId: u.userId, email: u.email };
}

/** Address and user agent of whoever is making the current request. */
export async function requestActor(): Promise<{ ip: string; userAgent: string | null }> {
  const h = await headers();
  return { ip: clientIp(h), userAgent: h.get("user-agent") };
}

/**
 * Password sign-in locked to one role: an admin cannot sign in on the vendor
 * page and vice versa. A wrong-role account is signed straight back out and
 * gets the same generic error as a wrong password, so neither page confirms
 * that an account exists on the other side. Always redirects.
 *
 * Throttled two ways before Supabase is asked anything. Per-IP stops one machine
 * working through a list of addresses; per-email stops a slow spread across many
 * machines from grinding one known staff account. Both count attempts rather
 * than hits, so neither leaks whether the address exists - the generic error
 * above would be pointless if the rate limit gave the answer instead.
 *
 * Every outcome is written to the audit log. A staff password is the key to
 * every member's file, including children's, so "who tried, from where, and did
 * it work" has to survive the request that asked.
 */
export async function signInAs(role: Role, email: string, password: string): Promise<never> {
  const loginPath = loginPathFor(role);
  const address = email.trim().toLowerCase();
  const { ip, userAgent } = await requestActor();
  const actor = { actorEmail: address, ip, userAgent };

  const byIp = await hitRateLimit(RATE_LIMITS.loginPerIp, ip);
  if (!byIp.allowed) {
    await recordSecurityEvent("login.throttled", { ...actor, detail: `${role}: per-address limit` });
    redirect(`${loginPath}?error=throttled&wait=${byIp.retryAfterSeconds}`);
  }
  const byEmail = await hitRateLimit(RATE_LIMITS.loginPerEmail, address);
  if (!byEmail.allowed) {
    await recordSecurityEvent("login.throttled", { ...actor, detail: `${role}: per-account limit` });
    redirect(`${loginPath}?error=throttled&wait=${byEmail.retryAfterSeconds}`);
  }

  const supa = await getSupabaseServer();
  const { error } = await supa.auth.signInWithPassword({ email, password });
  if (error) {
    await recordSecurityEvent("login.failure", { ...actor, detail: `${role} sign-in` });
    redirect(`${loginPath}?error=1`);
  }

  const u = await currentUser();
  if (!u || u.role !== role) {
    // Logged apart from a plain failure: correct credentials arriving on the
    // wrong door is a different event to investigate, even though the person
    // sees the identical message.
    await recordSecurityEvent("login.wrong_role", {
      ...actor,
      actorUserId: u?.userId ?? null,
      detail: `wanted ${role}, account is ${u?.role ?? "unknown"}`,
    });
    await supa.auth.signOut();
    redirect(`${loginPath}?error=1`);
  }
  await recordSecurityEvent("login.success", { ...actor, actorUserId: u.userId, detail: role });
  if (u.mustChangePassword) redirect("/admin/change-password");
  redirect(homePathFor(role));
}

/**
 * Leaves the crumb the header reads to label its button "My Account".
 *
 * Display only, and deliberately not httpOnly: the browser has to be able to
 * read it, and it carries one bit and no identity. See src/lib/account-hint.ts.
 * Nothing is authorised by it - /account is behind requireRole either way.
 */
export async function markAccountHint(on: boolean): Promise<void> {
  const cookieStore = await cookies();
  if (on) {
    cookieStore.set(ACCOUNT_HINT_COOKIE, "1", {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ACCOUNT_HINT_MAX_AGE_SECONDS,
    });
  } else {
    cookieStore.delete(ACCOUNT_HINT_COOKIE);
  }
}

export interface SignedInVendor {
  userId: string;
  vendorId: string | null;
  businessName: string | null;
  status: VendorStatus;
}

/**
 * The vendor portal always needs the vendor's own row, and every page has to
 * branch on approval status, so both come back together. A signed-in vendor
 * with no `dtl_vendors` row is treated as pending rather than crashing: the
 * account exists, the application record is what is missing.
 */
export async function requireVendor(): Promise<SignedInVendor> {
  const { userId } = await requireRole("vendor");
  const row = await one<{ id: string; business_name: string; status: VendorStatus }>(
    `SELECT CAST(id AS CHAR) AS id, businessName AS business_name, status
       FROM dtl_vendors WHERE supabaseUserId = ?`,
    [userId]
  );
  return {
    userId,
    vendorId: row?.id ?? null,
    businessName: row?.business_name ?? null,
    status: row?.status ?? "pending",
  };
}

/* ------------------------------------------------------------------------- *
 * Ambassador sign-in
 *
 * An ambassador arranges a court for a private group. Their account is made by
 * an administrator, like staff and partners, because of what it can do: mark a
 * member's booking paid on the session they run.
 *
 * "On the session they run" is the whole security question here, and
 * `requireAmbassadorFor` is the only place it is answered. Any action that
 * takes a session id from a form and does not go through it is a hole.
 * ------------------------------------------------------------------------- */

export interface SignedInAmbassador {
  userId: string;
  email: string | null;
}

/**
 * The signed-in ambassador, with their account attached to whatever an
 * administrator assigned to their address.
 *
 * The linking happens here rather than at account creation because of the order
 * the club works in: Lillian names an ambassador for a location long before
 * that person has signed in for the first time. The assignment waits on the
 * address; this is where the two meet.
 */
export async function requireAmbassador(): Promise<SignedInAmbassador> {
  const { userId, email } = await requireRole("ambassador");
  if (email) await linkAmbassadorAccount(userId, email);
  return { userId, email };
}

/**
 * The same, refused unless they actually run this session.
 *
 * Sends them back to their own list rather than showing an error: the only way
 * to arrive here is a session id that is not theirs, which is either a stale
 * link or somebody trying it on, and neither deserves an explanation.
 */
export async function requireAmbassadorFor(sessionId: string): Promise<SignedInAmbassador> {
  const ambassador = await requireAmbassador();
  if (!(await isAmbassadorFor(ambassador.userId, sessionId))) redirect("/ambassador");
  return ambassador;
}

/* ------------------------------------------------------------------------- *
 * Player sign-in
 *
 * A player account is a Supabase Auth user carrying profiles.role = 'player'.
 * Accounts are created lazily, on first sign-in, never at registration:
 * somebody who has never booked can still sign in and simply has nothing to
 * show, which is also what stops the sign-in page from revealing whether an
 * address is known to the club.
 *
 * Guest registration is untouched by all of this. No page requires an account
 * to browse or to book - sign-in is an offer, never a gate.
 *
 * Identity lives entirely in Supabase and booking data stays in MySQL, so this
 * adds no table and alters no column on the database shared with PKLball+.
 * Design: docs/superpowers/specs/2026-08-25-player-sign-in-design.md
 * ------------------------------------------------------------------------- */

const PLAYER_LOGIN = "/account/login";
const PLAYER_SIGNUP = "/account/signup";
const PLAYER_VERIFY = "/account/verify";

/**
 * Both sign-in steps are throttled before Supabase is asked anything: per-IP so
 * one machine cannot work through a list of addresses, per-email so a slow
 * spread across many machines cannot grind one known address. Both count
 * attempts rather than hits, so neither answers the question the generic
 * message exists to avoid.
 *
 * hitRateLimit() fails open by design, and that is right here too - a database
 * blip must not lock a player out of a form they can still fill in as a guest.
 *
 * Returns the query parameters to send back with, or null to continue. The
 * caller owns the path, because the verify page carries the address in its own
 * query string and would otherwise get two question marks.
 */
async function throttlePlayer(address: string, ip: string): Promise<string | null> {
  const byIp = await hitRateLimit(RATE_LIMITS.playerCodePerIp, ip);
  if (!byIp.allowed) return `error=throttled&wait=${byIp.retryAfterSeconds}`;
  const byEmail = await hitRateLimit(RATE_LIMITS.playerCodePerEmail, address);
  if (!byEmail.allowed) return `error=throttled&wait=${byEmail.retryAfterSeconds}`;
  return null;
}

/**
 * Makes sure a signed-in Supabase user has a player profile row.
 *
 * Written on first sign-in rather than at registration, and never over an
 * existing row: an administrator who happens to sign in with a code must not be
 * demoted to a player by doing so.
 */
async function ensurePlayerProfile(userId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  const { data } = await admin.from("profiles").select("role").eq("user_id", userId).single();
  if (data) return;
  const { error } = await admin.from("profiles").insert({ user_id: userId, role: "player" });
  // A duplicate here means two tabs raced and the row exists, which is the
  // outcome we wanted. Anything else is worth a console line but must not turn
  // a successful sign-in into an error page.
  if (error) console.error("player profile not created", userId, error.message);
}

/**
 * Step one: email the player a one-time code.
 *
 * The answer is the same whether or not the address has ever booked. Always
 * redirects to the verify page, so nothing about the outcome can be read off
 * the response.
 */
export async function requestPlayerCode(
  email: string,
  source: "signup" | "verify" = "signup"
): Promise<never> {
  const address = email.trim().toLowerCase();
  const failurePath =
    source === "verify"
      ? `${PLAYER_VERIFY}?email=${encodeURIComponent(address)}`
      : PLAYER_SIGNUP;
  const join = failurePath.includes("?") ? "&" : "?";
  const { ip, userAgent } = await requestActor();
  // Two dots in a row is not an address, and it is what the gmail dot-trick
  // bots send (q.uic.k..c@gmail.com, 2026-09-16/17). Resend rejects it after
  // Supabase has already made the account, so refuse it here first.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.includes(".."))
    redirect(`${failurePath}${join}error=email`);

  const stop = await throttlePlayer(address, ip);
  if (stop) redirect(`${failurePath}${join}${stop}`);

  const issued = await issuePlayerEmailCode(address);
  await recordSecurityEvent("player.code_requested", {
    actorEmail: address,
    ip,
    userAgent,
    actorUserId: issued.ok ? issued.userId : null,
    detail: issued.ok ? "code sent" : `send failed: ${issued.reason}`,
  });
  if (!issued.ok) redirect(`${failurePath}${join}error=send`);
  redirect(`${PLAYER_VERIFY}?email=${encodeURIComponent(address)}`);
}

/**
 * Step two: exchange the emailed code for a session.
 *
 * A wrong code is logged and sends the player back to the same page with the
 * address still in hand, so they are one field away from trying again rather
 * than starting over.
 */
export async function verifyPlayerCode(email: string, code: string): Promise<never> {
  const address = email.trim().toLowerCase();
  const digits = normalizeCode(code);
  const back = `${PLAYER_VERIFY}?email=${encodeURIComponent(address)}`;
  const { ip, userAgent } = await requestActor();
  const actor = { actorEmail: address, ip, userAgent };

  if (!isCodeShaped(digits)) redirect(`${back}&error=code`);

  const stop = await throttlePlayer(address, ip);
  if (stop) redirect(`${back}&${stop}`);

  const supa = await getSupabaseServer();
  const { data, error } = await supa.auth.verifyOtp({ email: address, token: digits, type: "email" });
  if (error || !data.user) {
    await recordSecurityEvent("player.signin_failed", { ...actor, detail: "wrong or expired code" });
    redirect(`${back}&error=code`);
  }

  await ensurePlayerProfile(data.user.id);
  const u = await currentUser();
  if (!u || !canActAs(u.role, "player")) {
    // A code issued to an existing staff or vendor address must not become a
    // privileged session through the public player sign-in flow.
    await supa.auth.signOut();
    await recordSecurityEvent("player.signin_failed", {
      ...actor,
      actorUserId: data.user.id,
      detail: "wrong door: privileged account used an emailed code",
    });
    // Not `error=code`: the code was correct, and telling a staff member it
    // was not leaves them requesting new ones forever. The session has already
    // been signed out above, so the member door stays shut either way.
    redirect(`${back}&error=staff`);
  }
  await recordSecurityEvent("player.signin", {
    ...actor,
    actorUserId: u.userId,
    detail: "emailed code",
  });
  await markAccountHint(true);
  redirect(homePathFor("player"));
}

/**
 * The optional password path.
 *
 * A player who books often can set a password and skip the trip to their inbox.
 * Nothing depends on it: a player who never sets one signs in with a code
 * forever, and a player who forgets theirs signs in with a code and sets a new
 * one. Locked to the player role for the same reason signInAs() is - staff
 * credentials must not open a door that was not built for them.
 */
export async function signInPlayerWithPassword(email: string, password: string): Promise<never> {
  const address = email.trim().toLowerCase();
  const { ip, userAgent } = await requestActor();
  const actor = { actorEmail: address, ip, userAgent };

  const stop = await throttlePlayer(address, ip);
  if (stop) redirect(`${PLAYER_LOGIN}?${stop}`);

  const supa = await getSupabaseServer();
  const { error } = await supa.auth.signInWithPassword({ email: address, password });
  if (error) {
    await recordSecurityEvent("player.signin_failed", { ...actor, detail: "password" });
    redirect(`${PLAYER_LOGIN}?error=password`);
  }

  const u = await currentUser();
  if (!u || !canActAs(u.role, "player")) {
    await supa.auth.signOut();
    await recordSecurityEvent("player.signin_failed", {
      ...actor,
      actorUserId: u?.userId ?? null,
      detail: `wrong door: account is ${u?.role ?? "unknown"}`,
    });
    redirect(`${PLAYER_LOGIN}?error=password`);
  }
  await recordSecurityEvent("player.signin", { ...actor, actorUserId: u.userId, detail: "password" });
  await markAccountHint(true);
  redirect(homePathFor("player"));
}

/**
 * Who is signed in as a player, or null. Unlike requireRole() this never
 * redirects: the registration form offers the household picker to a player and
 * behaves exactly as it always did for a guest.
 */
export async function currentPlayer(): Promise<{ userId: string; email: string } | null> {
  const u = await currentUser();
  if (!u || !canActAs(u.role, "player") || !u.email) return null;
  return { userId: u.userId, email: u.email };
}
