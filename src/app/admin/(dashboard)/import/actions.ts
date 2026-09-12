"use server";

import { requireRole } from "@/lib/auth";
import { q, one } from "@/lib/db/mysql";
import { parseImportCsv } from "@/lib/import";
import { insertRegistration } from "@/lib/queries/registrations";

/**
 * Ceilings on one import.
 *
 * The CSV arrives as a string in a Server Action, so Next's 1 MB body limit is
 * the only thing that was standing between a mis-selected file - a database
 * dump, a photo renamed .csv - and a loop doing an INSERT per line against the
 * shared database. These are far above any roster the club will ever import:
 * the biggest season is a few hundred players.
 */
const MAX_CSV_BYTES = 512 * 1024;
const MAX_CSV_ROWS = 2_000;

export interface ImportSummary {
  imported: number;
  skipped: string[];
  errors: string[];
}

export async function runImport(csvText: string): Promise<ImportSummary> {
  await requireRole("admin");

  if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_BYTES) {
    return {
      imported: 0,
      skipped: [],
      errors: [
        `That file is larger than ${Math.round(MAX_CSV_BYTES / 1024)} KB. Check you picked the roster CSV, and split it if it really is that big.`,
      ],
    };
  }

  const { rows, errors } = parseImportCsv(csvText);
  if (rows.length > MAX_CSV_ROWS) {
    return {
      imported: 0,
      skipped: [],
      errors: [`That file has ${rows.length} rows; the limit is ${MAX_CSV_ROWS}. Split it and import in parts.`],
    };
  }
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
    // The name is part of the key, not just the address: a household books
    // several people on one email, so matching on the address alone would read
    // the second child in a family as a re-run of the first and drop them from
    // the import without anybody noticing.
    const dup = await one<{ c: number }>(
      `SELECT COUNT(*) AS c FROM dtl_registrations
        WHERE sessionId = ? AND priceOptionId = ? AND email = ?
          AND LOWER(firstName) = ? AND LOWER(lastName) = ?
          AND status <> 'cancelled'`,
      [
        session.id,
        option.id,
        row.email.toLowerCase(),
        row.firstName.trim().toLowerCase(),
        row.lastName.trim().toLowerCase(),
      ]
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
        // Required by validation, and not a claim about this person: they paid
        // off-platform and never saw a waiver. `waiverOnFile: false` below is
        // what actually gets recorded.
        waiverAccepted: true,
        paymentMethod: "etransfer",
      },
      {
        method: "manual",
        staffEntry: true,
        status: "paid",
        // Nobody imported here has accepted anything yet. They are listed as
        // owing a consent until they do; see Admin → Registrations → Waiver.
        waiverOnFile: false,
      }
    );
    if (!result.ok) {
      skipped.push(`${row.firstName} ${row.lastName}: ${result.error}`);
      continue;
    }
    imported++;
  }

  return { imported, skipped, errors };
}
