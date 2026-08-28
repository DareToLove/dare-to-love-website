/**
 * Supabase exposes the authentication methods behind the current session as
 * AMR entries. Older client versions typed these as strings while current
 * versions return objects, so accept both shapes and fail closed on anything
 * unexpected.
 */
export function hasPasswordAuthentication(methods: readonly unknown[]): boolean {
  return methods.some((entry) => {
    if (entry === "password") return true;
    if (!entry || typeof entry !== "object") return false;
    return "method" in entry && entry.method === "password";
  });
}

/** Players may use email OTP; every privileged role is password-only. */
export function authenticationMethodsAllowRole(
  role: Role,
  methods: readonly unknown[]
): boolean {
  return role === "player" || hasPasswordAuthentication(methods);
}
import type { Role } from "./roles";
