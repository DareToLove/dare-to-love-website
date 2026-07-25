import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { redirect } from "next/navigation";
import { getSupabaseAdmin } from "./db/server";
import { one } from "./db/mysql";
import type { VendorStatus } from "./db/types";

export async function getSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
 * there — they would land on a page they are not allowed to use.
 */
export function loginPathFor(role: Role): string {
  return role === "vendor" ? "/vendor/login" : "/admin/login";
}

export async function currentUser(): Promise<{
  userId: string;
  role: Role;
  mustChangePassword: boolean;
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

/**
 * Password sign-in locked to one role: an admin cannot sign in on the vendor
 * page and vice versa. A wrong-role account is signed straight back out and
 * gets the same generic error as a wrong password, so neither page confirms
 * that an account exists on the other side. Always redirects.
 */
export async function signInAs(role: Role, email: string, password: string): Promise<never> {
  const loginPath = loginPathFor(role);
  const supa = await getSupabaseServer();
  const { error } = await supa.auth.signInWithPassword({ email, password });
  if (error) redirect(`${loginPath}?error=1`);

  const u = await currentUser();
  if (!u || u.role !== role) {
    await supa.auth.signOut();
    redirect(`${loginPath}?error=1`);
  }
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
