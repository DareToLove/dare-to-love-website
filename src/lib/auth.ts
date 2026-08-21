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

export type Role = "admin" | "vendor";

/**
 * Each role signs in on its own page. `/vendor/login` is linked publicly;
 * `/admin/login` is reachable only by typing the URL, so never send a vendor
 * there - they would land on a page they are not allowed to use.
 */
export function loginPathFor(role: Role): string {
  return role === "vendor" ? "/vendor/login" : "/admin/login";
}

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
    if (!data) return null;
    return {
      userId: user.id,
      role: data.role as Role,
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
export async function requireRole(role: Role): Promise<{ userId: string }> {
  const u = await currentUser();
  if (!u || u.role !== role) redirect(loginPathFor(role));
  if (u.mustChangePassword) redirect("/admin/change-password");
  return { userId: u.userId };
}

/** Where a signed-in user belongs once their password is settled. */
export function homePathFor(role: Role): string {
  return role === "vendor" ? "/vendor" : "/admin";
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
