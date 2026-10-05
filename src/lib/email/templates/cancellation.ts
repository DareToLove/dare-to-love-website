import { esc } from "../html";
import { wrap } from "../layout";
import { CLUB_CONTACT_LINE, dueTo, type NoticeAudience } from "@/lib/cancellation-notice";

export interface CancellationNotice {
  audience: NoticeAudience;
  firstName: string;
  /** "Pickleball", "Basketball". */
  programName: string;
  locationName: string;
  dateLabel: string;
  timeLabel: string;
  reason: string;
  /** Staff's own words, for drop-ins and packagers. Null = the standard email. */
  customText: string | null;
  /** The two courtesy codes, standard email to drop-ins and packagers only. */
  codes: { rebook: string; promo: string; expiresLabel: string } | null;
}

const signOff = `<p>${esc(CLUB_CONTACT_LINE)}</p>
  <p>Be well. God bless.<br/>The Admin Team at DARE to LOVE Sports Club</p>`;

/** The one-night cancellation notice, worded for who is receiving it. */
export function cancellationNoticeHtml(n: CancellationNotice): string {
  const what = `${esc(n.programName)} at <strong>${esc(n.locationName)}</strong> on
  <strong>${esc(n.dateLabel)}</strong> (${esc(n.timeLabel)})`;
  const opening = `<p>Dear ${esc(n.firstName)},</p>
  <p>${what} has been cancelled${esc(dueTo(n.reason))}.</p>`;

  let body: string;
  if (n.audience === "season") {
    body = `<p>The good news is that your current schedule still includes the guaranteed minimum
    number of games provided when you registered, so there is nothing you need to do.</p>`;
  } else if (n.customText) {
    body = n.customText
      .split(/\n{2,}/)
      .map((para) => `<p>${esc(para).replace(/\n/g, "<br/>")}</p>`)
      .join("");
  } else if (n.codes) {
    body = `<p>Please use <strong style="font-size: 20px;">${esc(n.codes.rebook)}</strong> to register for a
    different night or location - it covers one night.</p>
    <p>And as a thank-you for your patience, <strong style="font-size: 20px;">${esc(n.codes.promo)}</strong>
    is $5 off your next registration.</p>
    <p>Both codes expire on <strong>${esc(n.codes.expiresLabel)}</strong>. Type them into the registration
    form where it asks for a code.</p>`;
  } else {
    body = `<p>Reply to this email and we will gladly replace this date for you.</p>`;
  }

  return wrap(`
  <h2>Cancelled: ${esc(n.locationName)}, ${esc(n.dateLabel)}</h2>
  ${n.customText && n.audience !== "season" ? `<p>Dear ${esc(n.firstName)},</p>` : opening}
  ${body}
  ${signOff}`);
}
