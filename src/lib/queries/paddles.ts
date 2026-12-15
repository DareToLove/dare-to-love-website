import "server-only";
import { one } from "@/lib/db/mysql";
import type { PaddleChoice } from "@/lib/paddle";

/** The paddle question is a pickleball question. */
export async function isPickleballSession(sessionId: string): Promise<boolean> {
  const row = await one<{ slug: string }>(
    `SELECT p.slug FROM dtl_sessions s JOIN dtl_programs p ON p.id = s.programId WHERE s.id = ?`,
    [sessionId]
  );
  return row?.slug === "pickleball";
}

export interface PaddleRow {
  choice: PaddleChoice;
  nights: number;
  rental_cents: number;
}

export async function paddleForRegistration(registrationId: string): Promise<PaddleRow | null> {
  return one<PaddleRow>(
    `SELECT choice, nights, rentalCents AS rental_cents
       FROM dtl_registration_paddles WHERE registrationId = ?`,
    [registrationId]
  );
}
