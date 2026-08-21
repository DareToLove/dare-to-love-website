/**
 * Who counts as one member.
 *
 * The club has no accounts, so a member is a person seen across registrations.
 * A household books on one address - a parent enters their own email for each
 * of their kids - so the address alone is not the person: it is the address
 * plus the name on the booking. Both sides are normalized because the same
 * person types their name and address slightly differently season to season.
 *
 * The SQL in src/lib/queries/members.ts groups on the same two values, and the
 * name it hands back is already normalized, so a key that round-trips through a
 * URL matches the row it came from.
 */

/** Trimmed and lowercased, so "Mike.Chen@Gmail.com " is one address. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Trimmed, lowercased, and with runs of whitespace collapsed to one space. */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** The identity of one member, for React keys and lookups. */
export function memberKey(email: string, name: string): string {
  return `${normalizeEmail(email)}|${normalizeName(name)}`;
}

export interface MemberIdentity {
  email: string;
  name: string;
}

/** Whether two bookings belong to the same person. */
export function sameMember(a: MemberIdentity, b: MemberIdentity): boolean {
  return memberKey(a.email, a.name) === memberKey(b.email, b.name);
}

/**
 * Where one person's full profile lives. The name rides in the query string
 * because the address alone no longer names a member: a household shares one.
 */
export function memberHref(email: string, name: string): string {
  return `/admin/members/${encodeURIComponent(normalizeEmail(email))}?name=${encodeURIComponent(
    normalizeName(name)
  )}`;
}
