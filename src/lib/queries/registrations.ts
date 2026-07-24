import "server-only";
import { q, one, exec, getMysql } from "@/lib/db/mysql";
import { computeSpotsByDate } from "@/lib/capacity";
import { computeAmountCents } from "@/lib/pricing";
import { newEtransferRef } from "@/lib/reference-code";
import { todayToronto } from "@/lib/dates";
import { formatTime } from "@/lib/queries/locations";
import { loadCapacityRegs } from "@/lib/queries/capacity-db";
import type { PaymentMethod, PriceOption, Registration, RegistrationStatus } from "@/lib/db/types";
import type { RegistrationInput } from "@/lib/registration-validate";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import {
  adminNewRegistrationHtml,
  confirmationHtml,
  etransferInstructionsHtml,
  type SessionSummary,
} from "@/lib/email/templates";

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

// Every read of a registration row aliased back to the app's snake_case shape.
const REG_COLS = `CAST(id AS CHAR) AS id,
  CAST(sessionId AS CHAR) AS session_id,
  CAST(priceOptionId AS CHAR) AS price_option_id,
  firstName AS first_name, lastName AS last_name, email, phone,
  ageBracket AS age_bracket, skillLevel AS skill_level,
  amountCents AS amount_cents, paymentMethod AS payment_method, status,
  stripeCheckoutId AS stripe_checkout_id, etransferRef AS etransfer_ref,
  createdAt AS created_at`;

export async function getRegistrationById(id: string): Promise<Registration | null> {
  return one<Registration>(`SELECT ${REG_COLS} FROM dtl_registrations WHERE id = ?`, [id]);
}

export interface InsertOptions {
  method: PaymentMethod;
  status: RegistrationStatus;
}

export interface InsertResult {
  ok: true;
  registration: Registration;
  amountCents: number;
}
export interface InsertError {
  ok: false;
  error: string;
}

/**
 * Validated insert with capacity enforcement. Shared by the public
 * registration action and admin manual/import entry.
 */
export async function insertRegistration(
  input: RegistrationInput,
  opts: InsertOptions
): Promise<InsertResult | InsertError> {
  const priceOption = await one<PriceOption>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, kind, label,
            amountCents AS amount_cents, windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end
       FROM dtl_price_options WHERE id = ? AND sessionId = ?`,
    [input.priceOptionId, input.sessionId]
  );
  if (!priceOption) return { ok: false, error: "That package is no longer available." };

  let amountCents: number;
  try {
    amountCents = computeAmountCents(priceOption, input.selectedDateIds.length);
  } catch {
    return { ok: false, error: "Please pick at least one date for drop-in." };
  }

  // Capacity check on the dates this registration would occupy.
  const session = await one<{ capacity: number | null; default_capacity: number }>(
    `SELECT s.capacity, l.defaultCapacity AS default_capacity
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.id = ?`,
    [input.sessionId]
  );
  if (!session) return { ok: false, error: "That program was not found." };
  const capacity: number = session.capacity ?? session.default_capacity;

  const today = todayToronto();
  let checkDateIds: string[] = [];
  if (priceOption.kind === "dropin") {
    checkDateIds = input.selectedDateIds;
  } else {
    // Season/session occupies the next upcoming date, representative capacity check.
    const next = await one<{ id: string }>(
      `SELECT CAST(id AS CHAR) AS id FROM dtl_session_dates
        WHERE sessionId = ? AND status = 'available' AND playDate >= ?
        ORDER BY playDate LIMIT 1`,
      [input.sessionId, today]
    );
    checkDateIds = next ? [next.id] : [];
  }

  if (checkDateIds.length > 0) {
    const placeholders = checkDateIds.map(() => "?").join(",");
    const dateRows = await q<{ id: string; play_date: string; status: string }>(
      `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
         FROM dtl_session_dates WHERE id IN (${placeholders})`,
      checkDateIds
    );
    if (dateRows.some((d) => d.status !== "available") || dateRows.length !== checkDateIds.length)
      return { ok: false, error: "One of your chosen dates is no longer available." };

    const regs = await loadCapacityRegs([input.sessionId]);
    const spots = computeSpotsByDate(
      capacity,
      regs,
      dateRows.map((d) => ({ id: d.id, play_date: d.play_date }))
    );
    for (const d of dateRows) {
      if ((spots.get(d.id) ?? 0) < 1)
        return { ok: false, error: "That date just filled up. Please pick another." };
    }
  }

  const etransferRef = opts.method === "etransfer" ? newEtransferRef() : null;
  const res = await exec(
    `INSERT INTO dtl_registrations
       (sessionId, priceOptionId, firstName, lastName, email, phone, ageBracket,
        skillLevel, amountCents, paymentMethod, status, etransferRef)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      input.sessionId,
      input.priceOptionId,
      input.firstName.trim(),
      input.lastName.trim(),
      input.email.trim().toLowerCase(),
      input.phone.trim(),
      input.ageBracket,
      input.skillLevel,
      amountCents,
      opts.method,
      opts.status,
      etransferRef,
    ]
  );
  const reg = await getRegistrationById(String(res.insertId));
  if (!reg)
    return { ok: false, error: "Something went wrong saving your registration. Please try again." };

  if (priceOption.kind === "dropin" && input.selectedDateIds.length) {
    await getMysql().query(
      `INSERT INTO dtl_registration_dates (registrationId, sessionDateId) VALUES ?`,
      [input.selectedDateIds.map((id) => [Number(reg.id), Number(id)])]
    );
  }

  return { ok: true, registration: reg, amountCents };
}

export async function sessionSummaryFor(
  registration: Registration
): Promise<SessionSummary | null> {
  const s = await one<{
    weekday: number;
    start_time: string;
    end_time: string;
    name: string;
    address: string;
    entry_notes: string;
  }>(
    `SELECT s.weekday, s.startTime AS start_time, s.endTime AS end_time,
            l.name, l.address, l.entryNotes AS entry_notes
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.id = ?`,
    [registration.session_id]
  );
  if (!s) return null;
  const po = await one<{ label: string }>(
    `SELECT label FROM dtl_price_options WHERE id = ?`,
    [registration.price_option_id]
  );
  return {
    locationName: s.name,
    address: `${s.address}`,
    entryNotes: s.entry_notes,
    dayLabel: DAY_LABELS[s.weekday],
    timeLabel: `${formatTime(s.start_time)}–${formatTime(s.end_time)}`,
    packageLabel: po?.label ?? "",
  };
}

/** Fire the right emails for a registration in its current status. */
export async function sendRegistrationEmails(registration: Registration): Promise<void> {
  const summary = await sessionSummaryFor(registration);
  if (!summary) return;

  if (registration.status === "paid") {
    await sendEmail(
      registration.email,
      `You're registered: ${summary.locationName}`,
      confirmationHtml(registration, summary)
    );
  } else if (registration.payment_method === "etransfer") {
    await sendEmail(
      registration.email,
      `Almost done: send your e-transfer (${registration.etransfer_ref})`,
      etransferInstructionsHtml(registration, summary)
    );
  }

  const admin = adminNotifyEmail();
  if (admin) {
    const countRow = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_registrations WHERE sessionId = ? AND status <> 'cancelled'`,
      [registration.session_id]
    );
    const cap = await one<{ capacity: number | null; default_capacity: number }>(
      `SELECT s.capacity, l.defaultCapacity AS default_capacity
         FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId WHERE s.id = ?`,
      [registration.session_id]
    );
    const capacity = cap?.capacity ?? cap?.default_capacity ?? 0;
    await sendEmail(
      admin,
      `New registration: ${summary.locationName} (${registration.first_name} ${registration.last_name})`,
      adminNewRegistrationHtml(registration, summary, countRow?.c ?? 0, capacity)
    );
  }
}
