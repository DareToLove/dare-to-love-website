/**
 * The emergency contact as one line, for a roster a coach reads on a phone at
 * the side of a gym.
 *
 * Rendering lives here rather than in the email template because two places show
 * it - the daily roster email and the admin night panel - and a coach comparing
 * the two should not have to work out that they are the same contact.
 */
export interface EmergencyContactFields {
  name: string | null;
  phone: string | null;
  relationship: string | null;
}

/**
 * Returns null when there is nobody to call, so callers show "Not on file"
 * rather than an empty-looking contact. A name without a number counts as
 * nobody: it cannot be dialled when it matters.
 */
export function formatEmergencyContact(c: EmergencyContactFields | null): string | null {
  if (!c) return null;
  const name = (c.name ?? "").trim();
  const phone = (c.phone ?? "").trim();
  if (!name || !phone) return null;
  const relationship = (c.relationship ?? "").trim();
  return `${name}${relationship ? ` (${relationship})` : ""} · ${phone}`;
}
