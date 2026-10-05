/**
 * Who hears about a cancelled night, and what they are told (Lillian,
 * 2026-09-30).
 *
 * Three groups, because they are owed different things. A drop-in paid for
 * that night and gets a code to take another. A packager (the 12/4/10 night
 * packages - 'session' in the price table) is treated the same. A season
 * bundler is guaranteed a minimum number of nights, so as long as the court
 * stays above it they are only told - no code, no refund.
 */
export type NoticeAudience = "dropin" | "session" | "season";

export const NOTICE_AUDIENCES: readonly { id: NoticeAudience; label: string }[] = [
  { id: "dropin", label: "Drop-ins" },
  { id: "session", label: "Packagers (12 / 4 / 10 nights)" },
  { id: "season", label: "Season bundlers" },
];

/** Staff-written messages are capped so a notice stays an email, not a letter. */
export const CUSTOM_NOTICE_MAX = 1500;

/** The courtesy code is this much off, and both codes last this long. */
export const COURTESY_PROMO_CENTS = 500;
export const NOTICE_CODE_DAYS = 30;

export const CLUB_CONTACT_LINE =
  "Feel free to contact us with any questions at daretolovesportsclub@yahoo.com or text " +
  "416-993-6899 between 9:30 am and 2:30 pm or 416-712-9992. Please give us 24 hours to respond. " +
  "Voicemails are not checked.";

export function audienceFor(kind: string): NoticeAudience {
  return kind === "dropin" ? "dropin" : kind === "session" ? "session" : "season";
}

export interface NoticeChoice {
  audiences: NoticeAudience[];
  mode: "standard" | "custom";
  customText: string;
}

/** Reads the cancel dialog. A custom message with nothing in it is refused, not sent blank. */
export function parseNoticeChoice(form: {
  audiences: string[];
  mode: string;
  customText: string;
}): { ok: true; value: NoticeChoice } | { ok: false; error: string } {
  const audiences = NOTICE_AUDIENCES.map((a) => a.id).filter((id) => form.audiences.includes(id));
  if (audiences.length === 0) return { ok: false, error: "Choose who to email, or untick \"Email the registered players\"." };
  const mode = form.mode === "custom" ? "custom" : "standard";
  const customText = form.customText.trim();
  if (mode === "custom" && !customText) return { ok: false, error: "Write the message, or choose the standard email." };
  if (customText.length > CUSTOM_NOTICE_MAX)
    return { ok: false, error: `Keep the message under ${CUSTOM_NOTICE_MAX} characters.` };
  return { ok: true, value: { audiences, mode, customText } };
}

/** "due to snow" / "" - the reason as it reads inside a sentence. */
export function dueTo(reason: string): string {
  const r = reason.trim().replace(/[.\s]+$/, "");
  return r ? ` due to ${r.charAt(0).toLowerCase()}${r.slice(1)}` : "";
}
