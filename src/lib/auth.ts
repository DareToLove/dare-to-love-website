import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { redirect } from "next/navigation";
import { getSupabaseAdmin } from "./db/server";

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
            // Called from a Server Component render — safe to ignore; the
            // session refresh will happen in a server action instead.
          }
        },
      },
    }
  );
}

export type Role = "admin" | "vendor";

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
      mustChangePassword: user.user_metadata?.must_change_password === true,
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
  if (!u || u.role !== role) redirect("/admin/login");
  if (u.mustChangePassword) redirect("/admin/change-password");
  return { userId: u.userId };
}
