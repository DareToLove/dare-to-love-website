"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { one, exec } from "@/lib/db/mysql";
import { getRosterForSessionDate, type RosterPlayer } from "@/lib/queries/roster";
import { sendEmail } from "@/lib/email/send";
import { sessionCancelledHtml } from "@/lib/email/templates";
import { formatDateLong } from "@/lib/dates";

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
 */
export async function setSessionDateStatus(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("sessionDateId"));
  const status = String(formData.get("status")) === "cancelled" ? "cancelled" : "available";
  const notify = formData.get("notifyPlayers") === "on";

  const roster = notify && status === "cancelled" ? await getRosterForSessionDate(id) : null;

  const res = await exec(`UPDATE dtl_session_dates SET status = ? WHERE id = ?`, [status, id]);
  if (res.affectedRows > 0 && roster) {
    // A full court is 20+ serial Resend round trips; the night is already
    // cancelled, so staff get their page back and the notices go out after.
    after(async () => {
      const dateLabel = formatDateLong(roster.playDate);
      for (const player of roster.players) {
        try {
          await sendEmail(
            player.email,
            `Cancelled: ${roster.locationName}, ${dateLabel}`,
            sessionCancelledHtml(
              player.name.split(" ")[0],
              roster.locationName,
              dateLabel,
              roster.timeLabel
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
  await exec(
    `UPDATE dtl_price_options SET label = ?, amountCents = ?, saleStart = ?, saleEnd = ? WHERE id = ?`,
    [label, amount, saleStart, saleEnd, id]
  );
  revalidatePath("/admin/calendar");
}
