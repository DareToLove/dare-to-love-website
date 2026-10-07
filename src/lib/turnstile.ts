/**
 * Cloudflare Turnstile: proof a public form was filled in by a browser a
 * person was sitting at.
 *
 * The honeypot and the keyboard-mash check (form-spam.ts) only stop bots that
 * are careless. The contact and application forms kept filling the club inbox
 * after those shipped, so every public form now also carries a Turnstile
 * token, and the server asks Cloudflare whether it is real before anything is
 * saved or emailed. Most people never see a challenge; the few who do get one
 * checkbox, never a picture puzzle - which matters for an audience that skews
 * 50+.
 *
 * Off when TURNSTILE_SECRET_KEY is unset (local dev, e2e), so nothing breaks
 * before the keys exist. Cloudflare being unreachable counts as a pass: the
 * rate limit is still in front, and like every other guard on this site a
 * third-party outage must not close the club's forms.
 */

/** The hidden field the widget writes its token into. */
export const TURNSTILE_FIELD = "cf-turnstile-response";

/** What the visitor is told when the check did not pass. */
export const TURNSTILE_ERROR =
  "Please wait for the security check below the form to finish, then press the button again.";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyHuman(
  formData: FormData,
  ip: string,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch
): Promise<boolean> {
  return verifyHumanToken(String(formData.get(TURNSTILE_FIELD) ?? ""), ip, env, fetcher);
}

/**
 * The same check for an action that takes a typed object rather than a form -
 * the registration form submits by calling its action directly, so the token
 * travels as an argument.
 */
export async function verifyHumanToken(
  rawToken: string,
  ip: string,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch
): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  const token = rawToken.trim();
  // No token means the widget never ran: no JavaScript, or a script posting
  // straight at the action. The second is the whole point of this check.
  if (!token) return false;
  try {
    const res = await fetcher(VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    console.error("turnstile verify unreachable, letting the submission through", String(error));
    return true;
  }
}
