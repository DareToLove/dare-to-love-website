/**
 * Seed script.
 *
 * Pickleball, basketball and badminton come from `data/schedule-2026-27.ts`,
 * transcribed from the club's master schedule: 28 sessions with their real
 * venues, times, prices, capacities, skill bands, and the full published list of
 * play dates including cancellations and Dink & Dash nights. Summer camp is
 * still placeholder (no master schedule for it yet), as are all lat/lng, which
 * are neighbourhood approximations rather than geocoded addresses.
 *
 * No registrations are written unless --with-mock-registrations is passed. The
 * 2026/27 season opened with an empty book, and seeding invented players into a
 * live database would put strangers on rosters and in capacity counts.
 *
 * Run: npm run seed   (requires DATABASE_URL, the Aiven MySQL connection string, in .env.local or .env)
 */
import { readFileSync, existsSync, readdirSync } from "fs";
import { resolve } from "path";
import { playDates } from "../src/lib/dates";
import {
  mapImportedDropinDateIds,
  type ImportableSessionDate,
} from "../src/lib/imported-dropin-dates";
import { SCHEDULE_2026_27, DROPIN_CENTS } from "./data/schedule-2026-27";
import { newConfirmationToken } from "../src/lib/confirmation-token";
import { sq, sexec, scriptMysql } from "./mysql";

const WITH_MOCK_REGISTRATIONS = process.argv.includes("--with-mock-registrations");

// Minimal .env loader (avoid dotenv dep), same precedence as Next.js: .env.local wins over .env
for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL (Aiven MySQL connection string) in .env.local");
  process.exit(1);
}

/**
 * The exported forms never asked for a birth date. Seeded rows are REAL people
 * with REAL addresses, and the birthday cron emails whoever it finds, so making
 * one up would send strangers a greeting on a day that isn't their birthday.
 * Off unless SEED_FAKE_DOBS=1 - use it only against a throwaway database.
 *
 * When on: a stable date matching the age bracket, every seventh member born
 * today so the cron has someone to greet.
 */
const FAKE_DOBS = process.env.SEED_FAKE_DOBS === "1";
let dobCounter = 0;
function seedDob(bracket: string): string | null {
  if (!FAKE_DOBS) return null;
  const yearsAgo =
    bracket === "under18" ? 14 : bracket === "18-49" ? 34 : bracket === "50-64" ? 57 : 70;
  const today = new Date();
  const year = today.getFullYear() - yearsAgo;
  const n = dobCounter++;
  const born = new Date(Date.UTC(year, today.getMonth(), today.getDate()));
  // Spread the rest across the year; multiples of 7 keep today's month/day.
  if (n % 7 !== 0) born.setUTCDate(born.getUTCDate() + ((n * 53) % 365));
  return born.toISOString().slice(0, 10);
}

// Season dates are per-session now, read off each session's own published list
// in data/schedule-2026-27.ts - venues run to May or to June, and two do not
// start until January.
//
// Real camp runs early July to mid-August (site: "July 2 – Aug. 14"). Seeded for
// the next summer so the dates stay bookable in dev.
const CAMP_START = "2027-07-05";
const CAMP_END = "2027-08-13";

// weekday: 0=Sun..6=Sat
interface SeedLoc {
  name: string;
  city: string;
  address: string;
  weekday: number;
  start: string;
  end: string;
  entry?: string;
  lat?: number;
  lng?: number;
  /** Mock demand, 0..1 of capacity, so the finder shows a range of badges. */
  fill?: number;
}

/**
 * Summer camp locations, addresses, dates (July–mid-Aug) and 9–3 hours are the
 * REAL values from daretolovesports.ca/summer-camp (locations list + each
 * trip-activities page). Coordinates approximate as above.
 */
const CAMP_LOCATIONS: SeedLoc[] = [
  { name: "St. Veronica (Camp)", city: "Mississauga", address: "680 Novo Star Dr., Mississauga", weekday: 1, start: "09:00", end: "15:00", entry: "Drop-off from 8:50am; early drop-off 8am (extra fee)", lat: 43.5847, lng: -79.6998, fill: 0.6 },
  { name: "St. Raymond (Camp)", city: "Mississauga", address: "5735 Whitehorn Ave., Mississauga", weekday: 1, start: "09:00", end: "15:00", entry: "Drop-off from 8:50am; early drop-off 8am (extra fee)", lat: 43.6011, lng: -79.7192, fill: 0.4 },
  { name: "St. Teresa of Avila (Camp)", city: "Mississauga", address: "6675 Montevideo Rd., Mississauga", weekday: 1, start: "09:00", end: "15:00", entry: "4pm extended pick-up available (extra fee)", lat: 43.5798, lng: -79.7231, fill: 0.25 },
];

const CAPACITY = 30;

interface PriceSeed {
  kind: "season" | "session" | "dropin";
  label: string;
  amount_cents: number;
  window_start?: string;
  window_end?: string;
  sale_start?: string;
  sale_end?: string;
}

/** A price_options row after insert (id assigned). */
interface PriceRow {
  id: string;
  kind: string;
  amount_cents: number;
  label: string;
}

const CAMP_PRICES: PriceSeed[] = [
  { kind: "season", label: "Full week", amount_cents: 27500 },
  { kind: "dropin", label: "Single day", amount_cents: 6500 },
];

// ---------------------------------------------------------------------------
// Real registrations imported from the club's exported form CSVs.
// The CSVs contain member/minor PII, so they live in a gitignored folder and
// are only read locally at seed time. Missing folder = no real registrations
// (the sessions simply seed empty).
// ---------------------------------------------------------------------------
type Program = "pickleball" | "basketball" | "camp";

const REG_DIR = resolve(process.cwd(), "scripts/data/registrations");
const REG_FILES = existsSync(REG_DIR) ? readdirSync(REG_DIR) : [];

// venue name -> a stable substring of its CSV filename
const PICKLEBALL_CSV: Record<string, string> = {
  "St. Roch (Mondays)": "St.-Roch-Monday-Pickleball",
  "St. Francis Xavier": "St.-Francis-Xavier-Pickleball",
  "Chinguacousy SS": "Chinguacousy-SS-Pickleball",
  "Lorne Park SS": "Lorne-Park-SS-Pickleball",
  "Ruth Thompson MS": "Ruth-Thompson-Pickleball",
  "Lisgar MS": "Lisgar-MS-Pickleball",
  "St. Alphonsa CES": "St.-Alphonsa-CES-Pickleball",
  "St. Julia CES": "St.-Julia-CES-Pickleball",
  "Our Lady of Mount Carmel": "Our-Lady-of-Mount-Carmel-Pickleball",
  "Rick Hansen SS": "Rick-Hansen-Pickleball",
  "Father Daniel Zion": "Father-Daniel-Zion-Pickleball",
  "St. Roch (Thursdays)": "St.-Roch-Thursdays-Pickleball",
  "Cawthra Park SS": "Cawthra-SS-Pickleball",
  "Roberta Bondar PS": "Roberta-Bondar-Pickleball",
  "St. Marguerite d'Youville": "Marguerite-dYouville-Pickleball",
  "Erin Centre MS": "Erin-Centre-Pickleball",
  "St. Augustine SS": "St.-Augustine-Pickleball",
  "Mississauga SS": "Mississauga-SS-Pickleball",
};
const BASKETBALL_CSV: Record<string, string> = {
  "Father Daniel Zion": "Father-Daniel-Zion-Basketball",
  "Roberta Bondar PS": "Roberta-Bondar-Basketball",
  "Our Lady of Mount Carmel": "Our-Lady-of-Mount-Carmel-Basketball",
};
// camp venue name -> substring to match in the CSV's venue column
const CAMP_CSV_VENUE: Record<string, string> = {
  "St. Veronica (Camp)": "veronica",
  "St. Raymond (Camp)": "raymond",
  "St. Teresa of Avila (Camp)": "teresa",
};

/** RFC-4180-ish CSV parse: handles quoted fields, escaped quotes, CRLF. */
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let field = "",
    row: string[] = [],
    inQuotes = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const normHeader = (s: string) => s.replace(/[\\"]/g, "").trim().toLowerCase();
/** First header index whose normalized text contains every token. */
function col(headers: string[], ...tokens: string[]): number {
  return headers.findIndex((h) => {
    const n = normHeader(h);
    return tokens.every((t) => n.includes(t));
  });
}
const cell = (row: string[], i: number) => (i >= 0 ? (row[i] ?? "").trim() : "");

function readRows(fileSubstring: string): string[][] {
  const name = REG_FILES.find((f) => f.includes(fileSubstring));
  if (!name) return [];
  const rows = parseCSV(readFileSync(resolve(REG_DIR, name), "utf8"));
  return rows.length > 1 ? rows : [];
}

interface RegRow {
  session_id: string;
  price_option_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  age_bracket: string;
  skill_level: string;
  amount_cents: number;
  payment_method: string;
  status: string;
}

interface RegSeed {
  registration: RegRow;
  selectedDateIds: string[];
}

/**
 * Build real registration rows for a session from its exported CSV. Pickleball
 * registers the adult player; basketball/camp register the youth/camper with a
 * parent's contact details. Returns [] when no CSV maps to this venue.
 */
function realRegistrations(
  program: Program,
  sessionId: string,
  priceRows: PriceRow[],
  locName: string,
  sessionDates: ImportableSessionDate[],
  seasonStart: string,
  seasonEnd: string
): RegSeed[] {
  const priceByKind = (k: string) => priceRows.find((p) => p.kind === k) ?? priceRows[0];

  if (program === "pickleball") {
    const key = PICKLEBALL_CSV[locName];
    if (!key) return [];
    const rows = readRows(key);
    if (!rows.length) return [];
    const h = rows[0];
    const iFirst = col(h, "your", "first name");
    const iLast = col(h, "your", "last name");
    const iEmail = col(h, "email");
    const iPhone = col(h, "phone number");
    const iSkill = col(h, "skill level");
    const iPkg = col(h, "game nights package");
    const dateColumns = h
      .map((header, index) => ({ header: normHeader(header), index }))
      .filter(({ header }) => header.includes("drop-in/clinic game"))
      .map(({ index }) => index);
    return rows
      .slice(1)
      .filter((r) => cell(r, iFirst) || cell(r, iLast))
      .map((r) => {
        const isDrop = /drop/i.test(cell(r, iPkg));
        const price = priceByKind(isDrop ? "dropin" : "session");
        return {
          registration: {
            session_id: sessionId,
            price_option_id: price.id,
            first_name: cell(r, iFirst),
            last_name: cell(r, iLast),
            email: cell(r, iEmail),
            phone: cell(r, iPhone),
            age_bracket: "50-64",
            skill_level: cell(r, iSkill) || "Unspecified",
            amount_cents: price.amount_cents,
            payment_method: "manual",
            status: "paid",
          },
          selectedDateIds: isDrop
            ? mapImportedDropinDateIds(
                dateColumns.map((index) => cell(r, index)),
                sessionDates,
                seasonStart,
                seasonEnd
              )
            : [],
        };
      })
      .filter((seed) => {
        const isDropin = seed.registration.price_option_id === priceByKind("dropin").id;
        return !isDropin || seed.selectedDateIds.length > 0;
      });
  }

  if (program === "basketball") {
    const key = BASKETBALL_CSV[locName];
    if (!key) return [];
    const rows = readRows(key);
    if (!rows.length) return [];
    const h = rows[0];
    const iFirst = col(h, "youth", "first name");
    const iLast = col(h, "youth", "last name");
    const iEmail = col(h, "email");
    const iPhone = col(h, "phone number 1") >= 0 ? col(h, "phone number 1") : col(h, "phone number");
    const iSkill = col(h, "skill level");
    const price = priceRows[0];
    return rows
      .slice(1)
      .filter((r) => cell(r, iFirst) || cell(r, iLast))
      .map((r) => ({
        registration: {
          session_id: sessionId,
          price_option_id: price.id,
          first_name: cell(r, iFirst),
          last_name: cell(r, iLast),
          email: cell(r, iEmail),
          phone: cell(r, iPhone),
          age_bracket: "under18",
          skill_level: cell(r, iSkill) || "Unspecified",
          amount_cents: price.amount_cents,
          payment_method: "manual",
          status: "paid",
        },
        selectedDateIds: [],
      }));
  }

  // camp: one form, many venues, filter by the venue column
  const venueKey = CAMP_CSV_VENUE[locName];
  if (!venueKey) return [];
  const files = REG_FILES.filter((f) => f.includes("Summer-Camp-Registration-Form"));
  const price = priceByKind("season");
  const out: RegSeed[] = [];
  for (const f of files) {
    const rows = parseCSV(readFileSync(resolve(REG_DIR, f), "utf8"));
    if (rows.length < 2) continue;
    const h = rows[0];
    const iVenue = col(h, "camp venue");
    const iFirst = col(h, "camper", "first name");
    const iLast = col(h, "camper", "last name");
    const iEmail = col(h, "your email");
    const iPhone = col(h, "your phone");
    const iProg = col(h, "camp program");
    for (const r of rows.slice(1)) {
      if (!cell(r, iFirst) && !cell(r, iLast)) continue;
      if (!normHeader(cell(r, iVenue)).includes(venueKey)) continue;
      out.push({
        registration: {
          session_id: sessionId,
          price_option_id: price.id,
          first_name: cell(r, iFirst),
          last_name: cell(r, iLast),
          email: cell(r, iEmail),
          phone: cell(r, iPhone),
          age_bracket: "under18",
          skill_level: cell(r, iProg) || "Camper",
          amount_cents: price.amount_cents,
          payment_method: "manual",
          status: "paid",
        },
        selectedDateIds: [],
      });
    }
  }
  return out;
}

/**
 * The 2026/27 pickleball, basketball and badminton schedule, exactly as the club
 * published it. Unlike the camp seeding below, play dates are not generated from
 * a weekday rule - they are the club's own list, so a night the school took back
 * stays cancelled instead of reappearing as bookable.
 */
async function seedSchedule(programIdBySlug: (slug: string) => number) {
  for (const s of SCHEDULE_2026_27) {
    const locRes = await sexec(
      `INSERT INTO dtl_locations (name, address, city, lat, lng, entryNotes, gymNotes, defaultCapacity)
       VALUES (?,?,?,?,?,?,?,?)`,
      [s.name, s.address, s.city, s.lat, s.lng, s.entryNotes, s.courtNotes, s.capacity]
    );
    const locId = locRes.insertId;

    // The season runs from the first published night to the last, which is not
    // the same span for every venue: some run to May, some to June, and the two
    // Jan-start sessions have no autumn at all.
    const seasonStart = s.dates[0].date;
    const seasonEnd = s.dates[s.dates.length - 1].date;

    const sessRes = await sexec(
      `INSERT INTO dtl_sessions
         (programId, locationId, weekday, startTime, endTime, seasonStart, seasonEnd,
          capacity, skillLevel, courtNotes, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [
        programIdBySlug(s.program),
        locId,
        s.weekday,
        s.startTime,
        s.endTime,
        seasonStart,
        seasonEnd,
        s.capacity,
        s.skillLevel,
        s.courtNotes,
        s.status,
      ]
    );
    const sessId = sessRes.insertId;

    const seasonLabel =
      s.priceKind === "session"
        ? `Winter session (${monthLabel(seasonStart)}–${monthLabel(seasonEnd)})`
        : `Full season (${monthLabel(seasonStart)}–${monthLabel(seasonEnd)})`;

    await sexec(
      `INSERT INTO dtl_price_options
         (sessionId, kind, label, amountCents, windowStart, windowEnd)
       VALUES (?,?,?,?,?,?)`,
      [sessId, s.priceKind, seasonLabel, s.amountCents, seasonStart, seasonEnd]
    );
    // Training Ground is a coached block, not open play - it is sold as a whole
    // and has no drop-in rate.
    if (s.status !== "training") {
      await sexec(
        `INSERT INTO dtl_price_options (sessionId, kind, label, amountCents)
         VALUES (?,?,?,?)`,
        [sessId, "dropin", "Drop-in", DROPIN_CENTS]
      );
    }

    await sexec(
      `INSERT INTO dtl_session_dates (sessionId, playDate, status, isDinkAndDash) VALUES ?`,
      [s.dates.map((d) => [sessId, d.date, d.cancelled ? "cancelled" : "available", d.dinkAndDash ? 1 : 0])]
    );

    const open = s.dates.filter((d) => !d.cancelled).length;
    const dd = s.dates.filter((d) => d.dinkAndDash).length;
    console.log(
      `seeded ${s.program}/${s.name} (${s.code}): ${open}/${s.dates.length} nights playable, ${dd} Dink & Dash`
    );
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1];

async function seedLocations(
  programId: number,
  program: Program,
  locations: SeedLoc[],
  prices: PriceSeed[],
  seasonStart: string,
  seasonEnd: string
) {
  for (const loc of locations) {
    const locRes = await sexec(
      `INSERT INTO dtl_locations (name, address, city, lat, lng, entryNotes, defaultCapacity)
       VALUES (?,?,?,?,?,?,?)`,
      [loc.name, loc.address, loc.city, loc.lat ?? null, loc.lng ?? null, loc.entry ?? "", CAPACITY]
    );
    const locId = locRes.insertId;

    const sessRes = await sexec(
      `INSERT INTO dtl_sessions (programId, locationId, weekday, startTime, endTime, seasonStart, seasonEnd)
       VALUES (?,?,?,?,?,?,?)`,
      [programId, locId, loc.weekday, loc.start, loc.end, seasonStart, seasonEnd]
    );
    const sessId = sessRes.insertId;

    const priceRows: PriceRow[] = [];
    for (const p of prices) {
      const r = await sexec(
        `INSERT INTO dtl_price_options
           (sessionId, kind, label, amountCents, windowStart, windowEnd, saleStart, saleEnd)
         VALUES (?,?,?,?,?,?,?,?)`,
        [sessId, p.kind, p.label, p.amount_cents,
         p.window_start ?? null, p.window_end ?? null, p.sale_start ?? null, p.sale_end ?? null]
      );
      priceRows.push({ id: String(r.insertId), kind: p.kind, amount_cents: p.amount_cents, label: p.label });
    }

    const dates = playDates(loc.weekday, seasonStart, seasonEnd);
    if (dates.length) {
      await sexec(
        `INSERT INTO dtl_session_dates (sessionId, playDate) VALUES ?`,
        [dates.map((d) => [sessId, d])]
      );
    }
    const dateRows = await sq<{ id: number; play_date: string }>(
      `SELECT id, playDate AS play_date FROM dtl_session_dates WHERE sessionId = ? ORDER BY playDate`,
      [sessId]
    );
    const importableDates: ImportableSessionDate[] = dateRows.map((d) => ({
      id: String(d.id),
      play_date: d.play_date,
    }));

    const regs = WITH_MOCK_REGISTRATIONS
      ? realRegistrations(
          program,
          String(sessId),
          priceRows,
          loc.name,
          importableDates,
          seasonStart,
          seasonEnd
        )
      : [];
    for (const seed of regs) {
      const r = await sexec(
        `INSERT INTO dtl_registrations
           (confirmationToken, sessionId, priceOptionId, firstName, lastName, email, phone, dob, ageBracket,
            skillLevel, amountCents, paymentMethod, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [newConfirmationToken(), sessId, Number(seed.registration.price_option_id), seed.registration.first_name,
         seed.registration.last_name, seed.registration.email, seed.registration.phone,
         seedDob(seed.registration.age_bracket),
         seed.registration.age_bracket, seed.registration.skill_level, seed.registration.amount_cents,
         seed.registration.payment_method, seed.registration.status]
      );
      if (seed.selectedDateIds.length > 0) {
        await sexec(
          `INSERT INTO dtl_registration_dates (registrationId, sessionDateId) VALUES ?`,
          [seed.selectedDateIds.map((sessionDateId) => [r.insertId, Number(sessionDateId)])]
        );
      }
    }
    console.log(`seeded ${loc.name}: ${dates.length} dates, ${regs.length} real registrations`);
  }
}

async function main() {
  // Wipe previous seed data so reruns (e.g. after a network failure) don't duplicate rows.
  // Child tables first to satisfy foreign keys. Programs are kept and re-upserted.
  for (const table of [
    "dtl_registration_dates",
    "dtl_coach_assignments",
    "dtl_dropin_code_redemptions",
    "dtl_dropin_codes",
    "dtl_birthday_sends",
    "dtl_member_notes",
    "dtl_registrations",
    "dtl_session_dates",
    "dtl_price_options",
    "dtl_sessions",
    "dtl_locations",
  ]) {
    await sexec(`DELETE FROM ${table}`);
    console.log(`cleared ${table}`);
  }

  // Programs
  const programs = [
    { slug: "pickleball", name: "Pickleball", description: "Leagues, games, demo days, clinics & more. For first timers, competitors, and everything in between." },
    { slug: "basketball", name: "FAITH over Fear Basketball", description: "A combination of league play, skills and basketball IQ development." },
    { slug: "badminton", name: "Badminton", description: "Weekly evening badminton at three gyms across Mississauga and Brampton." },
    { slug: "summer-camp", name: "Summer Camp", description: "Discover. Learn. Play. Grow." },
  ];
  for (const p of programs) {
    await sexec(
      `INSERT INTO dtl_programs (slug, name, description) VALUES (?,?,?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)`,
      [p.slug, p.name, p.description]
    );
  }
  const progRows = await sq<{ id: number; slug: string }>(`SELECT id, slug FROM dtl_programs`);
  const bySlug = (s: string) => progRows.find((p) => p.slug === s)!;

  await seedSchedule((slug) => bySlug(slug).id);
  await seedLocations(bySlug("summer-camp").id, "camp", CAMP_LOCATIONS, CAMP_PRICES, CAMP_START, CAMP_END);

  // A demo promo code, so the drop-in code box has something to try in dev.
  await sexec(
    `INSERT INTO dtl_dropin_codes (code, freeNights, usesRemaining, totalUses, note)
     VALUES ('TESTNIGHT', 1, 5, 5, 'Seeded demo code')`
  );

  const countRow = await sq<{ c: number }>(`SELECT COUNT(*) AS c FROM dtl_sessions`);
  console.log(`done: ${countRow[0]?.c ?? 0} sessions total`);
  await scriptMysql().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
