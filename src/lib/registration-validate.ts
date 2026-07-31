import type { AgeBracket, PriceKind } from "./db/types";

export interface RegistrationInput {
  sessionId: string;
  priceOptionId: string;
  selectedDateIds: string[];
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  ageBracket: AgeBracket;
  skillLevel: string;
  waiverAccepted: boolean;
  // STRIPE DISABLED — was `"stripe" | "etransfer"`.
  paymentMethod: "etransfer";
}

const BRACKETS: AgeBracket[] = ["under18", "18-49", "50-64", "65plus"];

/** Returns null when valid, otherwise a user-facing error message. */
export function validateRegistrationInput(
  i: RegistrationInput,
  priceKind: PriceKind
): string | null {
  if (!i.sessionId || !i.priceOptionId) return "Please choose a package.";
  if (!i.firstName.trim()) return "Please enter your first name.";
  if (!i.lastName.trim()) return "Please enter your last name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) return "Please enter a valid email address.";
  if (!i.phone.trim() || i.phone.replace(/\D/g, "").length < 10)
    return "Please enter a phone number with area code.";
  if (!BRACKETS.includes(i.ageBracket)) return "Please choose your age group.";
  if (!i.skillLevel.trim()) return "Please choose your skill level.";
  if (priceKind === "dropin" && i.selectedDateIds.length < 1)
    return "Please pick at least one date for drop-in.";
  if (!i.waiverAccepted) return "Please read and accept the waiver to register.";
  // STRIPE DISABLED — was `i.paymentMethod !== "stripe" && i.paymentMethod !== "etransfer"`.
  if (i.paymentMethod !== "etransfer") return "Please choose how you'd like to pay.";
  return null;
}
