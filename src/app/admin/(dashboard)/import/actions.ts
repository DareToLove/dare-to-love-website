"use server";

import { requireRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";
import { parseImportCsv } from "@/lib/import";
import { insertRegistration } from "@/lib/queries/registrations";

export interface ImportSummary {
  imported: number;
  skipped: string[];
  errors: string[];
}

export async function runImport(csvText: string): Promise<ImportSummary> {
  await requireRole("admin");
  const db = getSupabaseAdmin();
  const { rows, errors } = parseImportCsv(csvText);
  const skipped: string[] = [];
  let imported = 0;

  const { data: sessions } = await db
    .from("sessions")
    .select("id, locations(name), price_options(*)");

  for (const row of rows) {
    const session = (sessions ?? []).find(
      (s) =>
        (s.locations as unknown as { name: string }).name.toLowerCase() ===
        row.locationName.toLowerCase()
    );
    if (!session) {
      skipped.push(`${row.firstName} ${row.lastName}: unknown location "${row.locationName}".`);
      continue;
    }
    const options = session.price_options as { id: string; label: string; kind: string }[];
    const option =
      options.find((p) => p.label.toLowerCase() === row.packageLabel.toLowerCase()) ??
      options.find((p) => p.kind === "season");
    if (!option) {
      skipped.push(`${row.firstName} ${row.lastName}: no package matches "${row.packageLabel}".`);
      continue;
    }

    // Idempotence: skip if this person already has this package at this session.
    const { count } = await db
      .from("registrations")
      .select("*", { count: "exact", head: true })
      .eq("session_id", session.id)
      .eq("price_option_id", option.id)
      .eq("email", row.email.toLowerCase())
      .neq("status", "cancelled");
    if ((count ?? 0) > 0) {
      skipped.push(`${row.firstName} ${row.lastName}: already registered (${row.email}).`);
      continue;
    }

    const result = await insertRegistration(
      {
        sessionId: session.id,
        priceOptionId: option.id,
        selectedDateIds: [],
        firstName: row.firstName,
        lastName: row.lastName,
        email: row.email,
        phone: row.phone,
        ageBracket: row.ageBracket,
        skillLevel: row.skillLevel,
        waiverAccepted: true,
        paymentMethod: "etransfer",
      },
      { method: "manual", status: "paid" }
    );
    if (!result.ok) {
      skipped.push(`${row.firstName} ${row.lastName}: ${result.error}`);
      continue;
    }
    imported++;
  }

  return { imported, skipped, errors };
}
