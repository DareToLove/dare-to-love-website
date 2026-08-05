import type { AgeBracket } from "./db/types";
import { isValidDob } from "./dob";
import { todayToronto } from "./dates";

export interface ImportRow {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** From an optional `dob` column; YYYY-MM-DD, null when absent or unusable. */
  dob: string | null;
  ageBracket: AgeBracket;
  skillLevel: string;
  locationName: string;
  packageLabel: string;
  amountCents: number;
}

const BRACKETS = ["under18", "18-49", "50-64", "65plus"];
const EXPECTED = [
  "first_name", "last_name", "email", "phone", "age_bracket",
  "skill_level", "location_name", "package_label", "amount_paid",
];

/** Minimal CSV line splitter with double-quote support. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export function parseImportCsv(
  text: string,
  today = todayToronto()
): { rows: ImportRow[]; errors: string[] } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  if (lines.length === 0) return { rows, errors: ["File is empty."] };

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx: Record<string, number> = {};
  for (const col of EXPECTED) {
    const i = header.indexOf(col);
    if (i === -1) return { rows: [], errors: [`Missing column: ${col}`] };
    idx[col] = i;
  }
  // Optional: older exports predate the birth date question.
  const dobIdx = header.indexOf("dob");

  for (let n = 1; n < lines.length; n++) {
    const cells = splitCsvLine(lines[n]);
    const get = (c: string) => cells[idx[c]] ?? "";
    const line = n + 1;

    const email = get("email");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Line ${line}: missing or invalid email.`);
      continue;
    }
    const bracket = get("age_bracket");
    if (!BRACKETS.includes(bracket)) {
      errors.push(`Line ${line}: unknown age bracket "${bracket}" (use under18, 18-49, 50-64, 65plus).`);
      continue;
    }
    const amount = Number(get("amount_paid"));
    if (!Number.isFinite(amount) || amount < 0) {
      errors.push(`Line ${line}: invalid amount_paid "${get("amount_paid")}".`);
      continue;
    }
    if (!get("first_name") || !get("last_name")) {
      errors.push(`Line ${line}: missing name.`);
      continue;
    }

    const dobCell = dobIdx === -1 ? "" : (cells[dobIdx] ?? "").trim();
    if (dobCell && !isValidDob(dobCell, today)) {
      errors.push(`Line ${line}: invalid dob "${dobCell}" (use YYYY-MM-DD).`);
      continue;
    }

    rows.push({
      firstName: get("first_name"),
      lastName: get("last_name"),
      email,
      phone: get("phone"),
      dob: dobCell || null,
      ageBracket: bracket as AgeBracket,
      skillLevel: get("skill_level"),
      locationName: get("location_name"),
      packageLabel: get("package_label"),
      amountCents: Math.round(amount * 100),
    });
  }
  return { rows, errors };
}
