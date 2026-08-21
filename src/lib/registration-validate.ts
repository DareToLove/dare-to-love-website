import type { AgeBracket, PriceKind } from "./db/types";
import { validateCity } from "./city";
import { isValidDob } from "./dob";
import { isHeardAbout } from "./intake";

export interface RegistrationInput {
  sessionId: string;
  priceOptionId: string;
  selectedDateIds: string[];
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD. The public form requires it; the age bracket is derived from it. */
  dob: string | null;
  /**
   * Only used when `dob` is missing - admin phone entry and CSV imports may
   * have a bracket and no birth date.
   */
  ageBracket?: AgeBracket;
  skillLevel: string;
  /**
   * Emergency contact. Required by the public form, optional on this type: admin
   * phone entry and the CSV importer write registrations straight through
   * `insertRegistration` without passing here, and the rows they carry - some of
   * them years old - have never had one. Same escape hatch `dob` uses.
   */
  emergencyName?: string | null;
  emergencyPhone?: string | null;
  emergencyRelationship?: string | null;
  /** Drop-in code the player typed, worth free nights. */
  dropinCode?: string | null;
  /** Promo code the player typed, worth money off. */
  promoCode?: string | null;
  /** Optional: which of `HEARD_ABOUT_OPTIONS` they picked. */
  heardAbout?: string | null;
  /** Optional: the city they play out of, as typed or as picked from the list. */
  city?: string | null;
  waiverAccepted: boolean;
  paymentMethod: "stripe" | "etransfer";
}

/** Digits only, so "(416) 555-0100" and "4165550100" compare equal. */
const digits = (s: string) => s.replace(/\D/g, "");

/** Returns null when valid, otherwise a user-facing error message. */
export function validateRegistrationInput(
  i: RegistrationInput,
  priceKind: PriceKind,
  today: string
): string | null {
  if (!i.sessionId || !i.priceOptionId) return "Please choose a package.";
  if (!i.firstName.trim()) return "Please enter your first name.";
  if (!i.lastName.trim()) return "Please enter your last name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)) return "Please enter a valid email address.";
  if (!i.phone.trim() || i.phone.replace(/\D/g, "").length < 10)
    return "Please enter a phone number with area code.";
  if (!i.dob) return "Please enter your date of birth.";
  if (!isValidDob(i.dob, today)) return "Please check your date of birth.";
  if (!i.skillLevel.trim()) return "Please choose your skill level.";
  if (priceKind === "dropin" && i.selectedDateIds.length < 1)
    return "Please pick at least one date for drop-in.";
  const emergencyName = (i.emergencyName ?? "").trim();
  const emergencyPhone = (i.emergencyPhone ?? "").trim();
  const emergencyRelationship = (i.emergencyRelationship ?? "").trim();
  if (!emergencyName) return "Please enter your emergency contact's name.";
  if (digits(emergencyPhone).length < 10)
    return "Please enter your emergency contact's phone number, with area code.";
  if (!emergencyRelationship)
    return "Please tell us how your emergency contact is related to you.";
  // A contact who is reachable only on the phone in the player's own pocket is
  // no contact at all. Usually a tabbing slip rather than a refusal, so the
  // message says what to do rather than scolding.
  if (digits(emergencyPhone) === digits(i.phone))
    return "Your emergency contact needs a different phone number from your own.";
  if (!i.waiverAccepted) return "Please read and accept the waiver to register.";
  if (i.paymentMethod !== "stripe" && i.paymentMethod !== "etransfer")
    return "Please choose how you'd like to pay.";
  // Both optional - only a value that is present and unusable is an error.
  const city = validateCity(i.city);
  if (city) return city;
  if (i.heardAbout && !isHeardAbout(i.heardAbout))
    return "Please choose one of the listed options for how you heard about us.";
  return null;
}
