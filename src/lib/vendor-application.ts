export interface VendorApplicationInput {
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  description: string;
  password: string;
  confirm: string;
}

export const DESCRIPTION_MAX = 1000;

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

/** Returns null when valid, otherwise a user-facing error message. */
export function validateVendorApplication(i: VendorApplicationInput): string | null {
  if (!i.businessName.trim()) return "Please enter your business name.";
  if (!i.contactName.trim()) return "Please enter a contact name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim()))
    return "Please enter a valid email address.";
  if (i.phone.replace(/\D/g, "").length < 10)
    return "Please enter a phone number with area code.";
  if (!i.description.trim()) return "Please describe what your business does.";
  if (i.description.trim().length > DESCRIPTION_MAX)
    return `Please keep the description shorter than ${DESCRIPTION_MAX} characters.`;
  if (normalizeWebsite(i.website) === false)
    return "That website address doesn't look right. Try something like example.com.";
  if (i.password.length < 8) return "Please choose a password with at least 8 characters.";
  if (i.password !== i.confirm) return "The two passwords don't match.";
  return null;
}
