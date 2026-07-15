import "server-only";
import { getSupabaseAdmin } from "@/lib/db/server";
import { spotsLeft } from "@/lib/capacity";
import { computeAmountCents } from "@/lib/pricing";
import { newEtransferRef } from "@/lib/reference-code";
import { todayToronto } from "@/lib/dates";
import { formatTime } from "@/lib/queries/locations";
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
  const db = getSupabaseAdmin();

  const { data: option, error: optErr } = await db
    .from("price_options")
    .select("*")
    .eq("id", input.priceOptionId)
    .eq("session_id", input.sessionId)
    .single();
  if (optErr || !option) return { ok: false, error: "That package is no longer available." };
  const priceOption = option as PriceOption;

  let amountCents: number;
  try {
    amountCents = computeAmountCents(priceOption, input.selectedDateIds.length);
  } catch {
    return { ok: false, error: "Please pick at least one date for drop-in." };
  }

  // Capacity check on the dates this registration would occupy.
  const { data: session, error: sessErr } = await db
    .from("sessions")
    .select("*, locations(*)")
    .eq("id", input.sessionId)
    .single();
  if (sessErr || !session) return { ok: false, error: "That program was not found." };
  const capacity: number = session.capacity ?? session.locations.default_capacity;

  const today = todayToronto();
  let checkDateIds: string[] = [];
  if (priceOption.kind === "dropin") {
    checkDateIds = input.selectedDateIds;
  } else {
    // Season/session occupies the next upcoming date — representative capacity check.
    const { data: next } = await db
      .from("session_dates")
      .select("id")
      .eq("session_id", input.sessionId)
      .eq("status", "available")
      .gte("play_date", today)
      .order("play_date")
      .limit(1);
    checkDateIds = (next ?? []).map((d) => d.id);
  }

  for (const dateId of checkDateIds) {
    const { data: dateRow } = await db
      .from("session_dates")
      .select("id, play_date, status")
      .eq("id", dateId)
      .single();
    if (!dateRow || dateRow.status !== "available")
      return { ok: false, error: "One of your chosen dates is no longer available." };

    const { data: regs } = await db
      .from("registrations")
      .select("id, price_options(kind, window_start, window_end), registration_dates(session_date_id)")
      .eq("session_id", input.sessionId)
      .neq("status", "cancelled");

    const seasonLikeCount = (regs ?? []).filter((r) => {
      const po = r.price_options as unknown as { kind: string; window_start: string | null; window_end: string | null };
      if (po.kind === "dropin") return false;
      const startsOk = !po.window_start || po.window_start <= dateRow.play_date;
      const endsOk = !po.window_end || po.window_end >= dateRow.play_date;
      return startsOk && endsOk;
    }).length;
    const dropinCountForDate = (regs ?? []).filter((r) => {
      const po = r.price_options as unknown as { kind: string };
      return (
        po.kind === "dropin" &&
        (r.registration_dates as { session_date_id: string }[]).some(
          (rd) => rd.session_date_id === dateRow.id
        )
      );
    }).length;

    if (spotsLeft({ capacity, seasonLikeCount, dropinCountForDate }) < 1)
      return { ok: false, error: "That date just filled up — please pick another." };
  }

  const { data: reg, error: insErr } = await db
    .from("registrations")
    .insert({
      session_id: input.sessionId,
      price_option_id: input.priceOptionId,
      first_name: input.firstName.trim(),
      last_name: input.lastName.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone.trim(),
      age_bracket: input.ageBracket,
      skill_level: input.skillLevel,
      amount_cents: amountCents,
      payment_method: opts.method,
      status: opts.status,
      etransfer_ref: opts.method === "etransfer" ? newEtransferRef() : null,
    })
    .select()
    .single();
  if (insErr || !reg)
    return { ok: false, error: "Something went wrong saving your registration. Please try again." };

  if (priceOption.kind === "dropin" && input.selectedDateIds.length) {
    await db.from("registration_dates").insert(
      input.selectedDateIds.map((id) => ({ registration_id: reg.id, session_date_id: id }))
    );
  }

  return { ok: true, registration: reg as Registration, amountCents };
}

export async function sessionSummaryFor(
  registration: Registration
): Promise<SessionSummary | null> {
  const db = getSupabaseAdmin();
  const { data: s } = await db
    .from("sessions")
    .select("*, locations(*)")
    .eq("id", registration.session_id)
    .single();
  if (!s) return null;
  const { data: po } = await db
    .from("price_options")
    .select("label")
    .eq("id", registration.price_option_id)
    .single();
  return {
    locationName: s.locations.name,
    address: `${s.locations.address}`,
    entryNotes: s.locations.entry_notes,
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
      `You're registered — ${summary.locationName}`,
      confirmationHtml(registration, summary)
    );
  } else if (registration.payment_method === "etransfer") {
    await sendEmail(
      registration.email,
      `Almost done — send your e-transfer (${registration.etransfer_ref})`,
      etransferInstructionsHtml(registration, summary)
    );
  }

  const admin = adminNotifyEmail();
  if (admin) {
    const db = getSupabaseAdmin();
    const { count } = await db
      .from("registrations")
      .select("*", { count: "exact", head: true })
      .eq("session_id", registration.session_id)
      .neq("status", "cancelled");
    const { data: s } = await db
      .from("sessions")
      .select("capacity, locations(default_capacity)")
      .eq("id", registration.session_id)
      .single();
    const capacity =
      s?.capacity ??
      (s?.locations as unknown as { default_capacity: number } | null)?.default_capacity ??
      0;
    await sendEmail(
      admin,
      `New registration — ${summary.locationName} (${registration.first_name} ${registration.last_name})`,
      adminNewRegistrationHtml(registration, summary, count ?? 0, capacity)
    );
  }
}
