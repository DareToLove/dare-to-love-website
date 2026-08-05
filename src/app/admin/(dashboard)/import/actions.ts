"use server";

import { requireRole } from "@/lib/auth";
import { q, one } from "@/lib/db/mysql";
import { parseImportCsv } from "@/lib/import";
import { insertRegistration } from "@/lib/queries/registrations";

export interface ImportSummary {
  imported: number;
  skipped: string[];
  errors: string[];
}

export async function runImport(csvText: string): Promise<ImportSummary> {
  await requireRole("admin");
  const { rows, errors } = parseImportCsv(csvText);
  const skipped: string[] = [];
  let imported = 0;

  const sessions = await q<{ id: string; location_name: string }>(
    `SELECT CAST(s.id AS CHAR) AS id, l.name AS location_name
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId`
  );
  const priceOptions = await q<{ id: string; session_id: string; label: string; kind: string }>(
    `SELECT CAST(id AS CHAR) AS id, CAST(sessionId AS CHAR) AS session_id, label, kind
       FROM dtl_price_options`
  );

  for (const row of rows) {
    const session = sessions.find(
      (s) => s.location_name.toLowerCase() === row.locationName.toLowerCase()
    );
    if (!session) {
      skipped.push(`${row.firstName} ${row.lastName}: unknown location "${row.locationName}".`);
      continue;
    }
    const options = priceOptions.filter((p) => p.session_id === session.id);
    const option =
      options.find((p) => p.label.toLowerCase() === row.packageLabel.toLowerCase()) ??
      options.find((p) => p.kind === "season");
    if (!option) {
      skipped.push(`${row.firstName} ${row.lastName}: no package matches "${row.packageLabel}".`);
      continue;
    }

    // Idempotence: skip if this person already has this package at this session.
    const dup = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_registrations
        WHERE sessionId = ? AND priceOptionId = ? AND email = ? AND status <> 'cancelled'`,
      [session.id, option.id, row.email.toLowerCase()]
    );
    if ((dup?.c ?? 0) > 0) {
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
        dob: row.dob,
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
