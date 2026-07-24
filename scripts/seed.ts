/**
 * Seed script: programs plus REAL venues/days/times/addresses transcribed from
 * daretolovesports.ca: 19 pickleball sessions, 11 FAITH over Fear basketball
 * sessions, 3 summer-camp locations, with price options, generated
 * session_dates, and mock registrations that give each session a different
 * availability level.
 *
 * Real: venue names, weekdays, addresses, entrances; pickleball times; camp
 * dates/hours; basketball & camp pricing. Still placeholder/mock: all lat/lng
 * (approximate, not geocoded), the `fill`/registrations (fictional demand),
 * basketball TIMES (not published on the site), and St. Francis Xavier's
 * basketball day (its page failed to load).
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
import { sq, sexec, scriptMysql } from "./mysql";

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

const SEASON_START = "2026-09-01";
const SEASON_END = "2027-06-30";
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
 * Pickleball venues, days, times, addresses and entrances are the REAL values
 * from daretolovesports.ca (each /pickleball-2/<venue> page), scraped and
 * transcribed. Coordinates are still APPROXIMATE MOCK VALUES placed near each
 * school's neighbourhood (not geocoded from the street address), so
 * "Sort by nearest" has something plausible to order by in development.
 * The `fill` values are mock demand so the finder shows a range of badges.
 */
const PICKLEBALL_LOCATIONS: SeedLoc[] = [
  { name: "St. Roch (Mondays)", city: "Brampton", address: "200 Valleyway Dr., Brampton", weekday: 1, start: "18:15", end: "20:00", entry: "Enter left side", lat: 43.7182, lng: -79.7501, fill: 0.5 },
  { name: "St. Francis Xavier", city: "Mississauga", address: "50 Bristol Rd. W., Mississauga", weekday: 1, start: "18:15", end: "20:00", entry: "Enter front door", lat: 43.5921, lng: -79.6817, fill: 1 },
  { name: "Chinguacousy SS", city: "Brampton", address: "1370 Williams Pkwy. E, Brampton", weekday: 1, start: "18:00", end: "20:00", lat: 43.7043, lng: -79.7628, fill: 0.9 },
  { name: "Lorne Park SS", city: "Mississauga", address: "1324 Lorne Park Ave., Mississauga", weekday: 2, start: "18:00", end: "20:00", entry: "Enter doors #23", lat: 43.5307, lng: -79.5983, fill: 0.87 },
  { name: "Ruth Thompson MS", city: "Mississauga", address: "5605 Freshwater Dr., Mississauga", weekday: 2, start: "18:00", end: "20:00", entry: "Enter front doors", lat: 43.5836, lng: -79.7194, fill: 0.3 },
  { name: "Lisgar MS", city: "Mississauga", address: "6755 Lisgar Dr., Mississauga", weekday: 2, start: "18:00", end: "20:00", entry: "Main entrance", lat: 43.5758, lng: -79.7541, fill: 0 },
  { name: "St. Alphonsa CES", city: "Brampton", address: "60 Olivia Marie Rd., Brampton", weekday: 2, start: "18:15", end: "20:00", entry: "Enter front door", lat: 43.6884, lng: -79.8146, fill: 0.6 },
  { name: "St. Julia CES", city: "Mississauga", address: "6770 Historic Trail, Mississauga", weekday: 3, start: "18:15", end: "20:00", entry: "Enter front doors", lat: 43.5612, lng: -79.7488, fill: 0.97 },
  { name: "Our Lady of Mount Carmel", city: "Mississauga", address: "3700 Trelawny Circle, Mississauga", weekday: 3, start: "18:15", end: "20:00", lat: 43.5689, lng: -79.7365, fill: 0.4 },
  { name: "Rick Hansen SS", city: "Mississauga", address: "1150 Dream Crest Rd., Mississauga", weekday: 3, start: "18:00", end: "20:00", entry: "Enter at back of school", lat: 43.5876, lng: -79.7302, fill: 0.2 },
  { name: "St. Michael CSS", city: "Bolton", address: "9130 Columbia Way, Bolton", weekday: 3, start: "20:15", end: "22:00", entry: "Enter front doors", lat: 43.8792, lng: -79.7305, fill: 0.83 },
  { name: "Father Daniel Zion", city: "Mississauga", address: "450 Hillcrest Ave., Mississauga", weekday: 4, start: "18:15", end: "20:00", entry: "Enter front doors", lat: 43.5901, lng: -79.6442, fill: 0.7 },
  { name: "St. Roch (Thursdays)", city: "Brampton", address: "200 Valleyway Blvd., Brampton", weekday: 4, start: "20:15", end: "22:00", entry: "Enter left side", lat: 43.7182, lng: -79.7501, fill: 1 },
  { name: "Cawthra Park SS", city: "Mississauga", address: "1305 Cawthra Rd., Mississauga", weekday: 5, start: "18:00", end: "20:00", entry: "Enter back doors", lat: 43.5762, lng: -79.5814, fill: 0.93 },
  { name: "Roberta Bondar PS", city: "Brampton", address: "30 Pantomine Blvd., Brampton", weekday: 5, start: "18:00", end: "20:00", entry: "Enter front doors", lat: 43.6968, lng: -79.8271, fill: 0.35 },
  { name: "St. Marguerite d'Youville", city: "Brampton", address: "10815 Dixie Rd., Brampton", weekday: 5, start: "18:00", end: "20:00", lat: 43.7418, lng: -79.7112, fill: 0.55 },
  { name: "Erin Centre MS", city: "Mississauga", address: "3240 Erin Centre Blvd., Mississauga", weekday: 5, start: "20:00", end: "22:00", entry: "Enter side doors", lat: 43.5721, lng: -79.7419, fill: 0.1 },
  { name: "St. Augustine SS", city: "Brampton", address: "27 Drinkwater Rd., Brampton", weekday: 5, start: "20:15", end: "22:00", entry: "Behind school", lat: 43.6839, lng: -79.8018, fill: 0.45 },
  { name: "Mississauga SS", city: "Mississauga", address: "550 Courtney Park Dr. W, Mississauga", weekday: 5, start: "20:00", end: "22:00", entry: "Entrance TBA", lat: 43.6290, lng: -79.7051, fill: 0.25 },
];

/**
 * FAITH over Fear (youth) basketball venues and days are the REAL values from
 * daretolovesports.ca (each /faith-over-fear-basketball/<venue>-fof page).
 * Addresses are real (reused from the pickleball venues where the same school
 * appears, otherwise looked up from the Peel/Dufferin-Peel board). Coordinates
 * are approximate mock values as above.
 *
 * TIMES ARE NOT PUBLISHED on the site (only in schedule graphics), so the
 * evening slot below is a PLACEHOLDER to confirm. St. Francis Xavier's day did
 * not load (its page erred) and is also a placeholder.
 */
const BASKETBALL_LOCATIONS: SeedLoc[] = [
  { name: "Britannia PS", city: "Mississauga", address: "1145 Swinbourne Dr., Mississauga", weekday: 1, start: "18:00", end: "20:00", lat: 43.6062, lng: -79.6598, fill: 0.6 },
  { name: "Chinguacousy SS", city: "Brampton", address: "1370 Williams Pkwy. E, Brampton", weekday: 1, start: "18:00", end: "20:00", lat: 43.7043, lng: -79.7628, fill: 0.9 },
  { name: "Lisgar MS", city: "Mississauga", address: "6755 Lisgar Dr., Mississauga", weekday: 1, start: "18:00", end: "20:00", lat: 43.5758, lng: -79.7541, fill: 0.4 },
  { name: "Father Daniel Zion", city: "Mississauga", address: "450 Hillcrest Ave., Mississauga", weekday: 2, start: "18:00", end: "20:00", lat: 43.5901, lng: -79.6442, fill: 0.5 },
  { name: "Fletcher's Creek Sr PS", city: "Brampton", address: "92 Malta Ave., Brampton", weekday: 2, start: "18:00", end: "20:00", lat: 43.6862, lng: -79.7601, fill: 0.2 },
  { name: "Roberta Bondar PS", city: "Brampton", address: "30 Pantomine Blvd., Brampton", weekday: 2, start: "18:00", end: "20:00", lat: 43.6968, lng: -79.8271, fill: 0.7 },
  { name: "St. Alphonsa CES", city: "Brampton", address: "60 Olivia Marie Rd., Brampton", weekday: 2, start: "18:00", end: "20:00", lat: 43.6884, lng: -79.8146, fill: 1 },
  { name: "Our Lady of Mount Carmel", city: "Mississauga", address: "3700 Trelawny Circle, Mississauga", weekday: 3, start: "18:00", end: "20:00", lat: 43.5689, lng: -79.7365, fill: 0.3 },
  { name: "St. Veronica CES", city: "Mississauga", address: "680 Novo Star Dr., Mississauga", weekday: 4, start: "18:00", end: "20:00", lat: 43.5847, lng: -79.6998, fill: 0.55 },
  { name: "St. Edmund (Gym C)", city: "Brampton", address: "275 Brisdale Dr., Brampton", weekday: 5, start: "18:00", end: "20:00", lat: 43.7003, lng: -79.8151, fill: 0.15 },
  { name: "St. Francis Xavier", city: "Mississauga", address: "50 Bristol Rd. W., Mississauga", weekday: 3, start: "18:00", end: "20:00", lat: 43.5921, lng: -79.6817, fill: 0.35 },
];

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

// Real pickleball packages from the registration forms: a winter session ($145,
// Jan–May) and a $10/night drop-in.
const PICKLEBALL_PRICES: PriceSeed[] = [
  { kind: "season", label: "Full season (Sep–Jun)", amount_cents: 17500 },
  { kind: "session", label: "Winter session (Jan–May)", amount_cents: 14500, window_start: "2027-01-05", window_end: "2027-05-29" },
  { kind: "dropin", label: "Drop-in", amount_cents: 1000 },
];

// Real FAITH over Fear pricing from the site: FUNdamentals (Fall) is free with an
// optional contribution; YDBL (Winter) is $299+tax early-bird / $495+tax regular
// (jersey extra $30–$60). Amounts here are pre-tax.
const BASKETBALL_PRICES: PriceSeed[] = [
  {
    kind: "session",
    label: "YDBL winter season (regular)",
    amount_cents: 49500,
    window_start: "2027-01-01",
    window_end: "2027-06-30",
    sale_start: "2026-12-01",
  },
  {
    kind: "session",
    label: "YDBL early bird (by Nov 30)",
    amount_cents: 29900,
    window_start: "2027-01-01",
    window_end: "2027-06-30",
    sale_end: "2026-11-30",
  },
  {
    kind: "session",
    label: "FUNdamentals (Fall): free / optional donation",
    amount_cents: 0,
    window_start: "2026-09-01",
    window_end: "2026-12-31",
    sale_end: "2026-12-31",
  },
];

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

    const regs = realRegistrations(
      program,
      String(sessId),
      priceRows,
      loc.name,
      importableDates,
      seasonStart,
      seasonEnd
    );
    for (const seed of regs) {
      const r = await sexec(
        `INSERT INTO dtl_registrations
           (sessionId, priceOptionId, firstName, lastName, email, phone, ageBracket,
            skillLevel, amountCents, paymentMethod, status)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [sessId, Number(seed.registration.price_option_id), seed.registration.first_name,
         seed.registration.last_name, seed.registration.email, seed.registration.phone,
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

  await seedLocations(bySlug("pickleball").id, "pickleball", PICKLEBALL_LOCATIONS, PICKLEBALL_PRICES, SEASON_START, SEASON_END);
  await seedLocations(bySlug("basketball").id, "basketball", BASKETBALL_LOCATIONS, BASKETBALL_PRICES, SEASON_START, SEASON_END);
  await seedLocations(bySlug("summer-camp").id, "camp", CAMP_LOCATIONS, CAMP_PRICES, CAMP_START, CAMP_END);

  const countRow = await sq<{ c: number }>(`SELECT COUNT(*) AS c FROM dtl_sessions`);
  console.log(`done: ${countRow[0]?.c ?? 0} sessions total`);
  await scriptMysql().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
