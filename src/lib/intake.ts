/**
 * How someone found the club - an optional intake question that helps decide
 * where to advertise. Not worth losing a registration over, so it is optional
 * and the form says why it is asked. Where people travel from is the other half
 * of that picture, and lives in `city.ts`.
 */

/**
 * Fixed list rather than free text, so the answers can actually be counted.
 * "Other" is last and deliberately vague - a text box here would collect
 * personal detail the club has no use for.
 */
export const HEARD_ABOUT_OPTIONS = [
  "A friend or family member",
  "Facebook or Instagram",
  "Google search",
  "PKLball+ (pklballplus.com)",
  "A club member handed me a card",
  "My church or community group",
  "Saw it at the school or community centre",
  "Other",
] as const;

export type HeardAbout = (typeof HEARD_ABOUT_OPTIONS)[number];

export function isHeardAbout(v: string): v is HeardAbout {
  return (HEARD_ABOUT_OPTIONS as readonly string[]).includes(v);
}
