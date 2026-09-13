import { randomBytes } from "crypto";

/** Readable, strong-enough temporary password (letters, digits, symbol). */
export function tempPassword(): string {
  const raw = randomBytes(12).toString("base64").replace(/[+/=]/g, "");
  return `Dtl-${raw.slice(0, 10)}!`;
}
