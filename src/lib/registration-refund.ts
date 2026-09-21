import { cardTotalCents, totalWithHstCents } from "@/lib/tax";

export function refundTotalCents(subtotal: number, method: string): number {
  return method === "stripe" ? cardTotalCents(subtotal) : totalWithHstCents(subtotal);
}

/** Staff record money already returned, including tax and any refunded fee. */
export function validateRefund(
  amount: string, givenOn: string, reference: string, maximumCents: number, today: string,
): { ok: true; cents: number } | { ok: false; error: string } {
  if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()))
    return { ok: false, error: "Enter a refund amount in dollars, with at most two decimal places." };
  const cents = Math.round(Number(amount) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents > maximumCents)
    return { ok: false, error: "The refund must be greater than zero and no more than the booking total." };
  const date = new Date(`${givenOn}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(givenOn) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== givenOn || givenOn > today)
    return { ok: false, error: "Enter a valid refund date, today or earlier." };
  if (!reference.trim() || reference.trim().length > 255)
    return { ok: false, error: "Enter how the refund was given or its reference (up to 255 characters)." };
  return { ok: true, cents };
}
