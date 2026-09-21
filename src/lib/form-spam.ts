/**
 * Form spam that gets past the honeypot.
 *
 * Every public form has a hidden `company_url` field, and the bots that fill
 * every field are caught by it. The ones that reach the club's inbox fill only
 * the visible fields, and they fill them with keyboard-mash: the volunteer
 * "bCoXPYgp5G" of 2026-09-16, available "G8p0aUoP5f", experience a 55-character
 * run of letters and digits. No person types a digit into their name, and no
 * person writes a ten-character word that mixes letters and digits, so those
 * two tells are the whole rule. A caught submission gets the same thank-you
 * page a real one does, so the bot has nothing to tune against.
 */

/** A name with a digit in it was typed by a script. */
export function looksLikeBotName(name: string): boolean {
  return /\d/.test(name);
}

/**
 * A run of ten or more letters-and-digits with at least two of each, standing
 * alone as a word. "COVID19" is too short, a postal code is split by a space,
 * a phone number has no letters and an email or URL has punctuation.
 */
export function hasGibberishToken(text: string): boolean {
  return text.split(/\s+/).some(
    (token) =>
      /^[A-Za-z0-9]{10,}$/.test(token) &&
      (token.match(/\d/g)?.length ?? 0) >= 2 &&
      (token.match(/[A-Za-z]/g)?.length ?? 0) >= 4
  );
}

/** One call per form: the person's name, and every free-text field they typed. */
export function looksLikeBotSubmission(name: string, texts: string[]): boolean {
  return looksLikeBotName(name) || texts.some(hasGibberishToken);
}
