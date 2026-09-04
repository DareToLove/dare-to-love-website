/**
 * The details a partner gives about their business, which they can change later
 * from the portal. Everything here is theirs to correct - a phone number, a new
 * website, a description that has gone stale - and none of it is a credential.
 */
export interface VendorProfileInput {
  businessName: string;
  serviceType: string;
  serviceTypeOther: string;
  contactName: string;
  phone: string;
  website: string;
  address: string;
  serviceArea: string;
  businessNumber: string;
  description: string;
}

/**
 * An application: the same business details, plus the two things only ever
 * given once, at the door.
 */
export interface VendorApplicationInput extends VendorProfileInput {
  email: string;
  password: string;
  confirm: string;
}

export const DESCRIPTION_MAX = 1000;

/**
 * The categories the club sorts partners into. `OTHER_SERVICE_TYPE` is the
 * escape hatch: picking it means the applicant types their own, and that typed
 * value is what gets stored, so the column never holds the word "Other".
 */
export const SERVICE_TYPES = [
  "Sports equipment & apparel",
  "Health & wellness",
  "Food & beverage",
  "Coaching & training",
  "Facility / venue",
  "Professional services",
  "Retail",
] as const;

export const OTHER_SERVICE_TYPE = "Other";
export const SERVICE_TYPE_MAX = 120;
export const SERVICE_AREA_MAX = 300;
export const ADDRESS_MAX = 300;

/**
 * Turns whatever a partner typed into a storable URL: `false` when it cannot be
 * used as a link, `null` when they left the field blank (it is optional).
 * A bare domain gets https:// so the Partners page can link it directly.
 */
export function normalizeWebsite(raw: string): string | null | false {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (!url.hostname.includes(".")) return false;
  return url.toString();
}

/**
 * The category to store: the dropdown value, or what they typed when they chose
 * "Other". `false` for a value that is not on the list (a hand-crafted POST) or
 * an "Other" with nothing filled in.
 */
export function resolveServiceType(
  serviceType: string,
  serviceTypeOther: string
): string | false {
  const picked = serviceType.trim();
  if (picked === OTHER_SERVICE_TYPE) {
    const typed = serviceTypeOther.trim();
    if (!typed || typed.length > SERVICE_TYPE_MAX) return false;
    return typed;
  }
  return (SERVICE_TYPES as readonly string[]).includes(picked) ? picked : false;
}

/**
 * Ontario business number: either the 9-digit BIN or the 15-character CRA
 * program account it sits inside (9 digits + 2 letters + 4 digits, e.g.
 * 123456789RT0001). Optional, so blank comes back as `null`; `false` is a value
 * that cannot be checked against the registry. Punctuation is dropped so the
 * stored form is comparable.
 */
export function normalizeBusinessNumber(raw: string): string | null | false {
  const cleaned = raw.replace(/[\s-]/g, "").toUpperCase();
  if (!cleaned) return null;
  if (/^\d{9}$/.test(cleaned)) return cleaned;
  if (/^\d{9}[A-Z]{2}\d{4}$/.test(cleaned)) return cleaned;
  return false;
}

/**
 * The business details, checked on their own.
 *
 * Split out from the application because the portal lets a partner edit exactly
 * these fields afterwards, and a second copy of the rules is how the form that
 * accepts a business and the form that edits it end up disagreeing about what a
 * valid business is. Returns null when valid, otherwise a user-facing message.
 */
export function validateVendorProfile(i: VendorProfileInput): string | null {
  if (!i.businessName.trim()) return "Please enter your business name.";
  if (resolveServiceType(i.serviceType, i.serviceTypeOther) === false)
    return "Please choose the type of service you provide.";
  if (!i.contactName.trim()) return "Please enter a contact name.";
  if (i.phone.replace(/\D/g, "").length < 10)
    return "Please enter a business phone number with area code.";
  if (!i.address.trim()) return "Please enter your business address.";
  if (i.address.trim().length > ADDRESS_MAX)
    return `Please keep the business address shorter than ${ADDRESS_MAX} characters.`;
  if (!i.serviceArea.trim()) return "Please tell us which areas you serve.";
  if (i.serviceArea.trim().length > SERVICE_AREA_MAX)
    return `Please keep the areas served shorter than ${SERVICE_AREA_MAX} characters.`;
  if (normalizeBusinessNumber(i.businessNumber) === false)
    return "That business number doesn't look right. Use the 9-digit number, or the full 123456789RT0001 form.";
  if (!i.description.trim()) return "Please describe what your business does.";
  if (i.description.trim().length > DESCRIPTION_MAX)
    return `Please keep the description shorter than ${DESCRIPTION_MAX} characters.`;
  if (normalizeWebsite(i.website) === false)
    return "That website address doesn't look right. Try something like example.com.";
  return null;
}

/** Returns null when valid, otherwise a user-facing error message. */
export function validateVendorApplication(i: VendorApplicationInput): string | null {
  const problem = validateVendorProfile(i);
  if (problem) return problem;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim()))
    return "Please enter a valid email address.";
  if (i.password.length < 8) return "Please choose a password with at least 8 characters.";
  if (i.password !== i.confirm) return "The two passwords don't match.";
  return null;
}
