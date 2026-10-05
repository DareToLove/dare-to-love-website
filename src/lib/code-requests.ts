import { formatCents } from "./money";
/**
 * An ambassador's request for a code for one of their players. Validated here,
 * minted only when staff approve - see src/lib/queries/code-requests.ts.
 */
export type CodeRequestKind = "free_nights" | "amount_off";

export const CODE_REQUEST_MAX_NIGHTS = 12;
export const CODE_REQUEST_MAX_OFF_CENTS = 25_000;
export const CODE_REQUEST_DAYS = 30;

export interface CodeRequestInput {
  playerName: string;
  playerEmail: string;
  kind: string;
  quantity: string;
  reason: string;
}

export function parseCodeRequest(
  input: CodeRequestInput
):
  | { ok: true; value: { playerName: string; playerEmail: string; kind: CodeRequestKind; quantity: number; reason: string } }
  | { ok: false; error: string } {
  const playerName = input.playerName.trim();
  const playerEmail = input.playerEmail.trim().toLowerCase();
  const reason = input.reason.trim();
  if (!playerName || playerName.length > 200) return { ok: false, error: "Enter the player's name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(playerEmail)) return { ok: false, error: "Enter the player's email." };
  if (!reason || reason.length > 500) return { ok: false, error: "Say why, in up to 500 characters." };
  if (input.kind === "free_nights") {
    const n = Number(input.quantity);
    if (!Number.isInteger(n) || n < 1 || n > CODE_REQUEST_MAX_NIGHTS)
      return { ok: false, error: `Free nights: 1 to ${CODE_REQUEST_MAX_NIGHTS}.` };
    return { ok: true, value: { playerName, playerEmail, kind: "free_nights", quantity: n, reason } };
  }
  if (input.kind === "amount_off") {
    if (!/^\d+(\.\d{1,2})?$/.test(input.quantity.trim())) return { ok: false, error: "Enter the dollars off, like 10." };
    const cents = Math.round(Number(input.quantity) * 100);
    if (cents < 100 || cents > CODE_REQUEST_MAX_OFF_CENTS)
      return { ok: false, error: `Dollars off: $1 to $${CODE_REQUEST_MAX_OFF_CENTS / 100}.` };
    return { ok: true, value: { playerName, playerEmail, kind: "amount_off", quantity: cents, reason } };
  }
  return { ok: false, error: "Choose free nights or dollars off." };
}

export function describeCodeRequest(kind: string, quantity: number): string {
  return kind === "free_nights"
    ? `${quantity} free night${quantity === 1 ? "" : "s"}`
    : `${formatCents(quantity)} off`;
}
