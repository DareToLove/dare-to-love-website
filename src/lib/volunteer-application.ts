/**
 * Volunteer sign-ups. Pure validation and shaping; the write lives in the
 * server action at src/app/(public)/volunteer/actions.ts.
 */

/** The ways to help, as offered on the volunteer page. */
export const VOLUNTEER_ROLES = [
  "Coach",
  "Assistant Coach",
  "Referee",
  "Scorekeeper",
  "Player",
  "Administration",
  "Fundraising",
] as const;

export const EXPERIENCE_MAX = 1000;
export const AVAILABILITY_MAX = 400;

export interface VolunteerApplicationInput {
  name: string;
  email: string;
  phone: string;
  roles: string[];
  availability: string;
  experience: string;
}

/**
 * Keeps only roles from the list, in the order the page shows them, with
 * duplicates dropped — the value is stored as one comma-separated string, so a
 * hand-crafted POST must not be able to put arbitrary text in that column.
 */
export function cleanRoles(roles: string[]): string[] {
  return VOLUNTEER_ROLES.filter((role) => roles.includes(role));
}

/** Returns null when valid, otherwise a user-facing error message. */
export function validateVolunteerApplication(i: VolunteerApplicationInput): string | null {
  if (!i.name.trim()) return "Please enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim()))
    return "Please enter a valid email address.";
  if (i.phone.replace(/\D/g, "").length < 10)
    return "Please enter a phone number with area code.";
  if (cleanRoles(i.roles).length === 0)
    return "Please choose at least one way you'd like to help.";
  if (i.availability.trim().length > AVAILABILITY_MAX)
    return `Please keep your availability shorter than ${AVAILABILITY_MAX} characters.`;
  if (i.experience.trim().length > EXPERIENCE_MAX)
    return `Please keep your note shorter than ${EXPERIENCE_MAX} characters.`;
  return null;
}

export type VolunteerStatus = "new" | "contacted" | "approved" | "declined";

export const VOLUNTEER_STATUSES: { value: VolunteerStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "approved", label: "Approved" },
  { value: "declined", label: "Not proceeding" },
];

export function isVolunteerStatus(value: string): value is VolunteerStatus {
  return VOLUNTEER_STATUSES.some((s) => s.value === value);
}
