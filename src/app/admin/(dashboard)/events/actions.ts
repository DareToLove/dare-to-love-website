"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { todayToronto } from "@/lib/dates";
import { validateEvent } from "@/lib/club-events";
import { deleteEvent, saveEvent, setEventCancelled } from "@/lib/queries/club-events";

function fail(message: string): never {
  redirect(`/admin/events?error=${encodeURIComponent(message)}`);
}

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export async function saveClubEvent(formData: FormData) {
  await requireRole("admin");

  const id = text(formData, "eventId") || undefined;
  const title = text(formData, "title");
  const eventDate = text(formData, "eventDate");
  const summary = text(formData, "summary");
  const signupUrl = text(formData, "signupUrl");
  // Staff type dollars; the database stores cents, like every other price here.
  const priceCents = Math.round(Number(formData.get("price") ?? 0) * 100);

  const problems = validateEvent(
    { title, eventDate, summary, priceCents, signupUrl },
    todayToronto()
  ).filter(
    // A past date is a warning on a new event and nothing at all on an edit:
    // staff fill the archive in deliberately, and refusing it would leave them
    // no way to record an event that has already run.
    (problem) => !problem.startsWith("That date has already passed")
  );
  if (problems.length > 0) fail(problems.join(" "));

  await saveEvent({
    id,
    title,
    summary,
    description: text(formData, "description"),
    eventDate,
    startTime: text(formData, "startTime") || null,
    endTime: text(formData, "endTime") || null,
    locationName: text(formData, "locationName"),
    address: text(formData, "address"),
    priceCents,
    signupUrl,
    published: formData.get("published") === "on",
  });

  revalidatePath("/admin/events");
  revalidatePath("/events");
  redirect("/admin/events");
}

export async function toggleEventCancelled(formData: FormData) {
  await requireRole("admin");
  await setEventCancelled(String(formData.get("eventId")), formData.get("cancel") === "1");
  revalidatePath("/admin/events");
  revalidatePath("/events");
}

export async function removeClubEvent(formData: FormData) {
  await requireRole("admin");
  await deleteEvent(String(formData.get("eventId")));
  revalidatePath("/admin/events");
  revalidatePath("/events");
}
