"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createVenue, deleteVenue, setVenueActive } from "@/lib/queries/venues";
import type { NewVenueInput } from "@/lib/venue-validate";
import type { ExtraNight } from "@/lib/venue-dates";

/** "22000", "220.00", "$220" -> 22000 cents. NaN stays NaN so validation says so. */
function dollarsToCents(raw: string): number {
  const cleaned = raw.replace(/[$,\s]/g, "");
  if (!cleaned) return NaN;
  return Math.round(Number(cleaned) * 100);
}

export async function addVenue(formData: FormData) {
  await requireRole("admin");

  const str = (key: string) => String(formData.get(key) ?? "").trim();
  const dropinRaw = str("dropinDollars");

  // The "+ Add another date" rows post as repeated fields, so the three lists
  // line up by position. A row left entirely blank is one the admin opened and
  // did not use; validation ignores it rather than refusing the whole form.
  const all = (key: string) => formData.getAll(key).map((v) => String(v).trim());
  const dates = all("extraDate");
  const startTimes = all("extraStartTime");
  const endTimes = all("extraEndTime");
  const extraNights: ExtraNight[] = dates
    .map((date, i) => ({
      date,
      startTime: startTimes[i] ?? "",
      endTime: endTimes[i] ?? "",
    }))
    .filter((night) => night.date !== "");

  const input: NewVenueInput = {
    programSlug: str("programSlug"),
    name: str("name"),
    address: str("address"),
    city: str("city"),
    entryNotes: str("entryNotes"),
    courtNotes: str("courtNotes"),
    weekday: Number(str("weekday")),
    startTime: str("startTime"),
    endTime: str("endTime"),
    seasonStart: str("seasonStart"),
    seasonEnd: str("seasonEnd"),
    capacity: Number(str("capacity")),
    skillLevel: str("skillLevel"),
    amountCents: dollarsToCents(str("seasonDollars")),
    priceKind: str("priceKind") === "session" ? "session" : "season",
    // Blank means a block sold whole, with no drop-in rate - the Training
    // Ground night. Zero would mean a free drop-in, which is a different thing.
    dropinCents: dropinRaw === "" ? null : dollarsToCents(dropinRaw),
    extraNights,
    status: (["open", "full", "training"] as const).includes(
      str("status") as "open" | "full" | "training"
    )
      ? (str("status") as "open" | "full" | "training")
      : "open",
  };

  const result = await createVenue(input);
  if (!result.ok) {
    redirect(`/admin/venues/new?error=${encodeURIComponent(result.error)}`);
  }

  // The calendar, the public schedule and the registration pages all read
  // sessions, so none of them would show the new venue until they re-rendered.
  revalidatePath("/admin/calendar");
  revalidatePath("/pickleball/schedule");
  revalidatePath("/pickleball");
  revalidatePath("/basketball");
  redirect(`/admin/calendar?added=${result.nights}`);
}

/**
 * Deletes a venue outright - the location, its season, its prices and every
 * play date - once the admin has typed the confirmation phrase.
 *
 * Separate from cancelling on purpose, and the two must not be reachable by the
 * same reflex: cancelling a night is the everyday control on the calendar
 * square, and this is a phrase typed into a dialog. `deleteVenue` re-checks the
 * phrase and refuses outright if anybody has registered - see
 * src/lib/queries/venues.ts.
 */
export async function removeVenue(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  const typed = String(formData.get("confirmation") ?? "");
  if (!sessionId) return;

  const result = await deleteVenue(sessionId, typed);
  if (!result.ok) {
    // Back to the court that was being deleted, which still exists to go back to.
    redirect(
      `/admin/calendar?session=${encodeURIComponent(sessionId)}&error=${encodeURIComponent(
        result.error
      )}`
    );
  }

  // The same pages addVenue revalidates: a deleted court has to leave the
  // public schedule as promptly as a new one arrives on it.
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/ambassadors");
  revalidatePath("/pickleball/schedule");
  revalidatePath("/pickleball");
  revalidatePath("/basketball");
  redirect(
    `/admin/calendar?deleted=${encodeURIComponent(result.venueName)}&nights=${result.nights}`
  );
}

/** Off the site or back on it - the venue that cannot be deleted, handled. */
export async function toggleVenueActive(formData: FormData) {
  await requireRole("admin");
  const sessionId = String(formData.get("sessionId") ?? "").trim();
  if (!sessionId) return;
  const active = String(formData.get("active")) === "1";
  await setVenueActive(sessionId, active);
  revalidatePath("/admin/calendar");
  revalidatePath("/admin/ambassadors");
  revalidatePath("/pickleball/schedule");
  revalidatePath("/pickleball");
  revalidatePath("/basketball");
  redirect(`/admin/calendar?session=${encodeURIComponent(sessionId)}`);
}
