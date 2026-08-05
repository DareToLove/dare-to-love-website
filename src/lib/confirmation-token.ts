import { randomBytes } from "crypto";

/**
 * Public receipt URLs must not reveal the registration table's sequential IDs.
 * Thirty-two random bytes provide 256 bits of entropy while remaining URL-safe
 * when encoded as lowercase hexadecimal.
 */
export function newConfirmationToken(): string {
  return randomBytes(32).toString("hex");
}

/** Reject legacy numeric IDs and malformed tokens before touching the database. */
export function isConfirmationToken(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}
