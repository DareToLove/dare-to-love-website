"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { setDinkAndDashPrices } from "@/lib/queries/dink-and-dash";
import { one, exec, q } from "@/lib/db/mysql";
import { datesInScope } from "@/lib/session-date-status";
import type { SessionDateStatus } from "@/lib/db/types";
import { getRosterForSessionDate, type RosterPlayer } from "@/lib/queries/roster";
import { sendEmail } from "@/lib/email/send";
import { cancellationNoticeHtml, sessionCancelledHtml } from "@/lib/email/templates";
import {
  audienceFor,
  NOTICE_CODE_DAYS,
  parseNoticeChoice,
  type NoticeChoice,
} from "@/lib/cancellation-notice";
import { mintCourtesyCodes } from "@/lib/queries/cancellation-codes";
import { addDays, formatDateLong, todayToronto } from "@/lib/dates";

export interface DateAttendees {
  locationName: string;
  dateLabel: string;
  timeLabel: string;
  capacity: number;
  coachNames: string[];
  players: RosterPlayer[];
}

/** Who is coming on one night, for the calendar's view panel. */
export async function getDateAttendees(sessionDateId: string): Promise<DateAttendees | null> {
  await requireRole("admin");
  const roster = await getRosterForSessionDate(sessionDateId);
  if (!roster) return null;
  return {
    locationName: roster.locationName,
    dateLabel: formatDateLong(roster.playDate),
    timeLabel: roster.timeLabel,
    capacity: roster.capacity,
    coachNames: roster.coachNames,
    players: roster.players,
  };
}

/**
 * Cancel or restore a night. The target status is explicit rather than a
 * toggle, so a double-tap can't undo what the first tap did.
 *
 * A cancellation may carry a reason - snow, a school event, a broken boiler.
 * It is optional, because the night still has to be cancellable at 6pm from a
 * phone, but when it is given it goes into the players' email as well as onto
 * the night, since "why?" is the reply the club gets to every cancellation.
 *
 * Restoring clears it. A reason left on a night that is back on would show up
 * next to a game that is being played.
 */
export async function setSessionDateStatus(formData: FormData) {
  const staff = await requireRole("admin");
  const id = String(formData.get("sessionDateId"));
  const status = String(formData.get("status")) === "cancelled" ? "cancelled" : "available";
  const notify = formData.get("notifyPlayers") === "on";
  // "rest" takes this night and every night after it at this court off in one
  // go - the shape of losing a permit, which Lillian was doing a square at a
  // time. Restores are always one night: putting a whole season back on is
  // rare enough to be done by hand, and cannot be done by mistake.
  const rest = status === "cancelled" && String(formData.get("scope")) === "rest";
  // Trimmed to the column's width here rather than truncated by MySQL, which in
  // non-strict mode would save a silently shortened reason.
  const reason =
    status === "cancelled"
      ? String(formData.get("reason") ?? "").trim().slice(0, 300)
      : "";

  // Who took the night out and when. Staff are asked both a week later, and
  // until now the answer was whoever remembered. Cleared by a restore, like the
  // reason: a name against a night that is back on reads as an accusation.
  const cancelledBy = status === "cancelled" ? (staff.email ?? "") : "";
  const cancelledAt = status === "cancelled" ? new Date() : null;

  // One night, by audience (Lillian, 2026-09-30): drop-ins and packagers get
  // courtesy codes or staff's own words; bundlers are told their guaranteed
  // nights still stand. Checked before anything changes, so a bad form leaves
  // the night as it was.
  let notice: NoticeChoice | null = null;
  if (notify && status === "cancelled" && !rest) {
    const parsed = parseNoticeChoice({
      audiences: formData.getAll("audience").map(String),
      mode: String(formData.get("noticeMode") ?? "standard"),
      customText: String(formData.get("customText") ?? ""),
    });
    if (!parsed.ok) calendarError(parsed.error);
    notice = parsed.value;
  }

  const roster = notify && status === "cancelled" ? await getRosterForSessionDate(id) : null;

  // The nights being taken off: this one, or this one and everything after it
  // at the same court that is still on. Already-cancelled nights keep their own
  // reason and their own name.
  const targets = rest
    ? await q<{ id: string }>(
        `SELECT CAST(later.id AS CHAR) AS id
           FROM dtl_session_dates night
           JOIN dtl_session_dates later
             ON later.sessionId = night.sessionId AND later.playDate >= night.playDate
          WHERE night.id = ? AND later.status <> 'cancelled'`,
        [id]
      )
    : [{ id }];
  if (targets.length === 0) {
    revalidatePath("/admin/calendar");
    return;
  }

  const placeholders = targets.map(() => "?").join(",");
  const res = await exec(
    `UPDATE dtl_session_dates
        SET status = ?, cancelReason = ?, cancelledBy = ?, cancelledAt = ?
      WHERE id IN (${placeholders})`,
    [status, reason, cancelledBy, cancelledAt, ...targets.map((t) => t.id)]
  );
  if (res.affectedRows > 0 && roster) {
    // A full court is 20+ serial Resend round trips; the night is already
    // cancelled, so staff get their page back and the notices go out after.
    //
    // For the rest of the season, one email per person, not one per night: a
    // season holder is on every night, and thirty notices for one lost court
    // is how a club ends up in the spam folder. Everyone booked on any of the
    // nights hears once.
    if (notice) {
      const choice = notice;
      after(() => sendCancellationNotices(roster, reason, choice));
      revalidatePath("/admin/calendar");
      return;
    }
    after(async () => {
      const dateLabel = formatDateLong(roster.playDate);
      const players = new Map(roster.players.map((p) => [p.email, p]));
      if (rest) {
        for (const t of targets) {
          if (t.id === id) continue;
          const other = await getRosterForSessionDate(t.id);
          for (const p of other?.players ?? []) if (!players.has(p.email)) players.set(p.email, p);
        }
      }
      for (const player of players.values()) {
        try {
          await sendEmail(
            player.email,
            `Cancelled: ${roster.locationName}, ${rest ? `from ${dateLabel}` : dateLabel}`,
            sessionCancelledHtml(
              player.name.split(" ")[0],
              roster.locationName,
              dateLabel,
              roster.timeLabel,
              reason,
              rest
            )
          );
        } catch (e) {
          console.error("cancellation email failed", player.email, e);
        }
      }
    });
  }
  revalidatePath("/admin/calendar");
}

/**
 * One email per person per group, with that group's wording. A household with
 * two drop-ins on one address gets one email, and one pair of codes.
 */
async function sendCancellationNotices(
  roster: NonNullable<Awaited<ReturnType<typeof getRosterForSessionDate>>>,
  reason: string,
  choice: NoticeChoice
) {
  const dateLabel = formatDateLong(roster.playDate);
  const expiresAt = addDays(todayToronto(), NOTICE_CODE_DAYS);
  const sent = new Set<string>();
  for (const player of roster.players) {
    const audience = audienceFor(player.purchase);
    const key = `${player.email}|${audience}`;
    if (!choice.audiences.includes(audience) || sent.has(key)) continue;
    sent.add(key);
    try {
      const custom = audience !== "season" && choice.mode === "custom" ? choice.customText : null;
      const codes =
        audience !== "season" && !custom
          ? {
              ...(await mintCourtesyCodes(player.email, expiresAt, `Cancelled ${roster.locationName} ${roster.playDate}`)),
              expiresLabel: formatDateLong(expiresAt),
            }
          : null;
      await sendEmail(
        player.email,
        `Cancelled: ${roster.locationName}, ${dateLabel}`,
        cancellationNoticeHtml({
          audience,
          firstName: player.name.split(" ")[0],
          programName: roster.programName,
          locationName: roster.locationName,
          dateLabel,
          timeLabel: roster.timeLabel,
          reason,
          customText: custom,
          codes,
        })
      );
    } catch (e) {
      console.error("cancellation notice failed", player.email, e);
    }
  }
}

/** Sends staff back to the calendar with something to read. */
function calendarError(message: string): never {
  redirect(`/admin/calendar?error=${encodeURIComponent(message)}`);
}

/**
 * Move a night's start/end time. `scope=date` shifts this occurrence only;
 * `scope=series` changes the session's weekly time and clears every
 * per-occurrence override, so "all dates" really means all of them.
 */
export async function updateSessionDateTime(formData: FormData) {
  await requireRole("admin");
  const sessionDateId = String(formData.get("sessionDateId"));
  const startTime = String(formData.get("startTime") ?? "").trim();
  const endTime = String(formData.get("endTime") ?? "").trim();
  const scope = String(formData.get("scope")) === "series" ? "series" : "date";
  // A backwards pair would render as "9 pm–7 pm" on every roster, tile and
  // email downstream, so it is rejected rather than saved. Said out loud, not
  // swallowed: the dialog closes on submit, so a silent return looks exactly
  // like a save that worked, and staff would only find out from a player.
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime))
    calendarError("Enter both times as HH:MM.");
  if (endTime <= startTime) calendarError("The end time has to be after the start time.");

  const row = await one<{ session_id: string }>(
    `SELECT CAST(sessionId AS CHAR) AS session_id FROM dtl_session_dates WHERE id = ?`,
    [sessionDateId]
  );
  if (!row) calendarError("That night is no longer on the schedule.");

  if (scope === "series") {
    await exec(`UPDATE dtl_sessions SET startTime = ?, endTime = ? WHERE id = ?`, [
      startTime,
      endTime,
      row.session_id,
    ]);
    await exec(
      `UPDATE dtl_session_dates SET startTime = NULL, endTime = NULL WHERE sessionId = ?`,
      [row.session_id]
    );
  } else {
    await exec(`UPDATE dtl_session_dates SET startTime = ?, endTime = ? WHERE id = ?`, [
      startTime,
      endTime,
      sessionDateId,
    ]);
  }
  revalidatePath("/admin/calendar");
}

export async function updateSession(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("sessionId"));
  const startTime = String(formData.get("startTime"));
  const endTime = String(formData.get("endTime"));
  const capacityRaw = String(formData.get("capacity") ?? "");
  const capacity = capacityRaw ? Number(capacityRaw) : null;
  await exec(
    `UPDATE dtl_sessions SET startTime = ?, endTime = ?, capacity = ? WHERE id = ?`,
    [startTime, endTime, capacity, id]
  );
  revalidatePath("/admin/calendar");
}

export async function updatePriceOption(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("priceOptionId"));
  const label = String(formData.get("label"));
  const amount = Math.round(Number(formData.get("amountDollars")) * 100);
  const saleStart = String(formData.get("saleStart") ?? "").trim() || null;
  const saleEnd = String(formData.get("saleEnd") ?? "").trim() || null;
  if (!Number.isFinite(amount) || amount < 0) return;
  // Optional and display only: blank clears it. A form without the field (an
  // older tab) leaves the stored value alone rather than wiping it.
  const regularField = formData.get("regularDollars");
  const regular = regularCentsFrom(regularField);
  if (regular === "invalid") return;
  // A new name is for new bookings only (Marie, 2026-12-18). Bookings store
  // their package name when made; this catches any row written without one,
  // before the old name is gone.
  await exec(
    `UPDATE dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
        SET r.packageLabel = po.label
      WHERE r.priceOptionId = ? AND r.packageLabel IS NULL`,
    [id]
  );
  await exec(
    regularField === null
      ? `UPDATE dtl_price_options SET label = ?, amountCents = ?, saleStart = ?, saleEnd = ? WHERE id = ?`
      : `UPDATE dtl_price_options SET label = ?, amountCents = ?, saleStart = ?, saleEnd = ?, regularCents = ? WHERE id = ?`,
    regularField === null
      ? [label, amount, saleStart, saleEnd, id]
      : [label, amount, saleStart, saleEnd, regular, id]
  );
  revalidatePath("/admin/calendar");
}

/**
 * Open or close bookings on nights that are still going ahead.
 *
 * Distinct from cancelling: a full night still plays, still prints a roster,
 * still needs a coach. It just stops selling spots. See
 * src/lib/session-date-status.ts.
 *
 * Scope is either one night, or every remaining night of a weekly session -
 * optionally narrowed to a date range, which is how staff close, say, the rest
 * of September without touching October. Cancelled nights and nights already
 * played are never swept up; `datesInScope` is where that rule lives, and it is
 * tested.
 *
 * No player email either way. Nobody's booking changed - the only people
 * affected are ones who have not registered yet.
 */
export async function setSessionDateFullness(formData: FormData) {
  await requireRole("admin");
  const full = String(formData.get("full")) === "1";
  const target: SessionDateStatus = full ? "full" : "available";

  const sessionDateId = String(formData.get("sessionDateId") ?? "").trim();
  if (sessionDateId) {
    // A cancelled night is a stronger statement than a full one; changing it
    // here would quietly tell players the game is back on.
    await exec(
      `UPDATE dtl_session_dates SET status = ?
        WHERE id = ? AND status <> 'cancelled'`,
      [target, sessionDateId]
    );
    revalidatePath("/admin/calendar");
    return;
  }

  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;

  const from = String(formData.get("from") ?? "").trim() || null;
  const to = String(formData.get("to") ?? "").trim() || null;

  const dates = await q<{ id: string; play_date: string; status: string }>(
    `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
       FROM dtl_session_dates WHERE sessionId = ?`,
    [sessionId]
  );
  const scoped = datesInScope(dates, { from, to }, todayToronto());
  if (scoped.length === 0) {
    redirect(
      `/admin/calendar?session=${sessionId}&error=${encodeURIComponent(
        "No upcoming nights matched that range, so nothing changed."
      )}`
    );
  }

  const placeholders = scoped.map(() => "?").join(",");
  await exec(
    `UPDATE dtl_session_dates SET status = ? WHERE id IN (${placeholders})`,
    [target, ...scoped.map((d) => d.id)]
  );
  revalidatePath("/admin/calendar");
}

/** A regular price typed in dollars: cents, null for blank, or "invalid". */
function regularCentsFrom(raw: FormDataEntryValue | null): number | null | "invalid" {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const cents = Math.round(Number(text) * 100);
  return Number.isFinite(cents) && cents >= 0 ? cents : "invalid";
}

/** Back to the same court with a message, so the panel the form sat in stays open. */
function sessionError(sessionId: string, message: string): never {
  redirect(`/admin/calendar?session=${encodeURIComponent(sessionId)}&error=${encodeURIComponent(message)}`);
}

/**
 * The club-wide Dink & Dash price (2026-12-11). Every court's tournament
 * package is created automatically at this price and follows it when it
 * changes - see src/lib/queries/dink-and-dash.ts. Bookings already made keep
 * what they paid.
 */
export async function setDinkAndDashPrice(formData: FormData) {
  await requireRole("admin");
  const back = String(formData.get("sessionId") ?? "");
  const fail = (message: string): never =>
    /^\d+$/.test(back) ? sessionError(back, message) : calendarError(message);
  const price = Math.round(Number(formData.get("amountDollars")) * 100);
  const regular = regularCentsFrom(formData.get("regularDollars"));
  if (!Number.isFinite(price) || price < 0) fail("Enter the tournament price in dollars.");
  if (regular === "invalid") fail("Enter the regular price in dollars, or leave it empty.");
  await setDinkAndDashPrices({ priceCents: price, regularCents: regular as number | null });
  revalidatePath("/admin/calendar");
}

/**
 * Marks a night as a Dink & Dash night, or takes the mark off. The master
 * schedule sets most of them, but nights move - St. Francis Xavier's December
 * tournament landed on the 14th, which the schedule did not have.
 *
 * Bookings already on the night are left as they are: they were taken at the
 * price on offer when they were made.
 */
export async function setDinkAndDashNight(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "");
  const playDate = String(formData.get("playDate") ?? "").trim();
  const on = String(formData.get("on")) === "1";
  if (!/^\d+$/.test(sessionId)) calendarError("Pick a court first.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(playDate)) sessionError(sessionId, "Pick the night's date.");
  const res = await exec(
    `UPDATE dtl_session_dates SET isDinkAndDash = ? WHERE sessionId = ? AND playDate = ?`,
    [on ? 1 : 0, sessionId, playDate]
  );
  if (res.affectedRows === 0)
    sessionError(sessionId, `This court does not play on ${formatDateLong(playDate)}.`);
  revalidatePath("/admin/calendar");
  revalidatePath(`/register/${sessionId}`);
}
