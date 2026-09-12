import { esc } from "../html";
import { wrap, sisterSite } from "../layout";

/**
 * The sub's own confirmation. They are doing somebody a favour at short notice
 * and have never been on the club's list before, so this carries the two things
 * they do not already know: where, and when.
 */
export function subConfirmationHtml({
  firstName,
  when,
  location,
  address,
  seatOf,
}: {
  firstName: string;
  when: string;
  location: string;
  address: string;
  /** The bundler whose seat they are covering. */
  seatOf: string;
}): string {
  return wrap(`
  <h2>You're on the list, ${esc(firstName)}</h2>
  <p>You're covering <strong>${esc(seatOf)}</strong>'s spot:</p>
  <p style="font-size: 22px; font-weight: bold;">${esc(when)}</p>
  <p><strong>${esc(location)}</strong><br>${esc(address)}</p>
  <p>Nothing to pay - the spot is already paid for. Just turn up. Bring indoor
  shoes with non-marking soles; we have paddles and balls if you need them.</p>
  <p>Cannot make it after all? Reply to this email and let us know, so the spot
  can go back to the person who gave it to you.</p>
  ${sisterSite}`);
}

/**
 * The consent request, for somebody the club has on a roster who never saw the
 * waiver.
 *
 * Mostly imported registrants: they paid the club in person or by transfer and
 * were entered from a spreadsheet, so nobody ever put the terms in front of
 * them. Media consent is mandatory, so this is not a formality - it is the
 * difference between being able to play and not.
 */
export function consentRequestHtml({
  firstName,
  location,
  link,
}: {
  firstName: string;
  location: string;
  link: string;
}): string {
  return wrap(`
  <h2>One thing left, ${esc(firstName)}</h2>
  <p>You are registered to play at <strong>${esc(location)}</strong>, but we do
  not have your waiver and media consent on file. Everyone who plays has to
  accept them, and it takes a minute:</p>
  <p><a href="${esc(link)}" style="font-size: 20px; font-weight: bold;">Read and accept</a></p>
  <p>If you have already done this, nothing is wrong - the link will simply tell
  you so.</p>
  ${sisterSite}`);
}

/** Told to the bundler, who asked somebody to cover and then heard nothing. */
export function subAppointedHtml({
  subName,
  when,
  location,
}: {
  subName: string;
  when: string;
  location: string;
}): string {
  return wrap(`
  <h2>Your spot is covered</h2>
  <p><strong>${esc(subName)}</strong> has taken your spot for
  <strong>${esc(when)}</strong> at ${esc(location)}, and given us their details.</p>
  <p>Nothing else for you to do. You'll show on the night's list with their name
  beside yours, the way it has always been written.</p>
  <p>If they can no longer come, open your account page and take them off the
  spot - then you can send a new link to somebody else.</p>
  ${sisterSite}`);
}
