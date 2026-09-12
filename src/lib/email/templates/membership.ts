import { esc } from "../html";
import { wrap } from "../layout";

/* ------------------------------------------------------------------------- *
 * Recurring membership
 *
 * A charge that repeats needs a paper trail the member can find later, so each
 * turn of the subscription that changes what they will be billed gets its own
 * note. All three say where the opt-out lives, because the whole point of the
 * account page is that stopping does not require asking a person.
 * ------------------------------------------------------------------------- */

const accountLink = (site: string) =>
  `<p>Manage or stop your membership any time at
  <a href="${site}/account" style="color: #e22b2b; font-weight: bold;">${site}/account</a>.</p>`;

/** Sent once, when a membership first goes live. */
export function membershipStartedHtml(
  firstName: string,
  renewsOn: string | null,
  site: string
): string {
  return wrap(`
  <h2>You're a member${firstName ? `, ${esc(firstName)}` : ""}!</h2>
  <p>Your DARE to LOVE Sports Club membership is active. Thank you for backing
  community sport in Peel Region.</p>
  ${
    renewsOn
      ? `<p>It renews automatically on <strong>${esc(renewsOn)}</strong>, and we will
         charge the card you used. You can opt out any time before then and keep
         your membership until that date.</p>`
      : `<p>It renews automatically. You can opt out any time and keep your
         membership until the end of the period you have paid for.</p>`
  }
  ${accountLink(site)}`);
}

/** Sent when the member opts out. Confirms what they still have. */
export function membershipCancelledHtml(endsOn: string | null): string {
  return wrap(`
  <h2>Your membership will not renew</h2>
  <p>You've opted out, and <strong>you will not be charged again</strong>.</p>
  ${
    endsOn
      ? `<p>Your membership stays active until <strong>${esc(endsOn)}</strong> - you have
         paid through to then, so nothing changes before that date.</p>`
      : `<p>Your membership stays active until the end of the period you have already
         paid for.</p>`
  }
  <p>Changed your mind? You can turn it back on from your account page before it ends.</p>`);
}

/**
 * Sent when a renewal payment fails. Deliberately not written as a threat: the
 * usual cause is an expired card, the membership is still on while Stripe
 * retries, and the member has done nothing wrong.
 */
export function membershipPaymentFailedHtml(firstName: string, site: string): string {
  return wrap(`
  <h2>We couldn't take your membership payment${firstName ? `, ${esc(firstName)}` : ""}</h2>
  <p>Your card was declined when your membership last renewed. This is usually an
  expired or replaced card, and nothing has been cancelled - your membership is
  still active while we retry.</p>
  <p>Updating the card sorts it out. If you would rather stop instead, you can opt
  out on the same page and you will not be charged again.</p>
  ${accountLink(site)}`);
}
