/**
 * Seed script: programs, 18 pickleball locations/sessions from the old site
 * plus mock basketball and summer-camp sessions, price options, generated
 * session_dates, and mock registrations that give each session a different
 * availability level.
 *
 * Development data. Coordinates are approximate and the registrations are
 * fictional — see the notes on PICKLEBALL_LOCATIONS and mockRegistrations.
 *
 * Run: npm run seed   (requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local or .env)
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { playDates } from "../src/lib/dates";

// Minimal .env loader (avoid dotenv dep) — same precedence as Next.js: .env.local wins over .env
for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const SEASON_START = "2026-09-01";
const SEASON_END = "2027-06-30";
const CAMP_START = "2027-07-05";
const CAMP_END = "2027-08-27";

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
 * Coordinates are APPROXIMATE MOCK VALUES placed near each school's real
 * neighbourhood — they are not geocoded from the street addresses. They exist
 * so "Sort by nearest" has something plausible to order by in development.
 * Geocode them for real before these distances are shown to a member.
 */
const PICKLEBALL_LOCATIONS: SeedLoc[] = [
  { name: "St. Roch (Mondays)", city: "Brampton", address: "200 Valleyway Dr., Brampton", weekday: 1, start: "18:15", end: "20:00", lat: 43.7182, lng: -79.7501, fill: 0.5 },
  { name: "St. Francis Xavier", city: "Mississauga", address: "50 Bristol Rd. W., Mississauga", weekday: 1, start: "18:15", end: "20:00", lat: 43.5921, lng: -79.6817, fill: 1 },
  { name: "Chinguacousy SS", city: "Brampton", address: "1370 Williams Pkwy., Brampton", weekday: 1, start: "18:00", end: "20:00", lat: 43.7043, lng: -79.7628, fill: 0.9 },
  { name: "Lorne Park SS", city: "Mississauga", address: "1324 Lorne Park Ave., Mississauga", weekday: 2, start: "18:00", end: "20:00", entry: "Enter doors #23", lat: 43.5307, lng: -79.5983, fill: 0.87 },
  { name: "Ruth Thompson MS", city: "Mississauga", address: "5605 Freshwater Dr., Mississauga", weekday: 2, start: "18:00", end: "20:00", lat: 43.5836, lng: -79.7194, fill: 0.3 },
  { name: "Lisgar MS", city: "Mississauga", address: "6265 Lisgar Dr., Mississauga", weekday: 2, start: "18:00", end: "20:00", lat: 43.5758, lng: -79.7541, fill: 0 },
  { name: "St. Alphonsa CES", city: "Brampton", address: "65 Brisdale Dr., Brampton", weekday: 2, start: "18:15", end: "20:00", lat: 43.6884, lng: -79.8146, fill: 0.6 },
  { name: "St. Julia CES", city: "Mississauga", address: "6770 Historic Trail, Mississauga", weekday: 3, start: "18:15", end: "20:00", lat: 43.5612, lng: -79.7488, fill: 0.97 },
  { name: "Our Lady of Mount Carmel", city: "Mississauga", address: "3700 Trelawny Circle, Mississauga", weekday: 3, start: "18:15", end: "20:00", lat: 43.5689, lng: -79.7365, fill: 0.4 },
  { name: "Rick Hansen SS", city: "Mississauga", address: "1150 Dream Crest Rd., Mississauga", weekday: 3, start: "20:00", end: "22:00", lat: 43.5876, lng: -79.7302, fill: 0.2 },
  { name: "St. Michael CES", city: "Bolton", address: "308 Columbia Way, Bolton", weekday: 3, start: "20:15", end: "22:00", lat: 43.8792, lng: -79.7305, fill: 0.83 },
  { name: "Father Daniel Zion", city: "Brampton", address: "60 Daviselm Dr., Brampton", weekday: 4, start: "18:15", end: "20:00", lat: 43.7261, lng: -79.8043, fill: 0.7 },
  { name: "St. Roch (Thursdays)", city: "Brampton", address: "200 Valleyway Dr., Brampton", weekday: 4, start: "20:15", end: "22:00", lat: 43.7182, lng: -79.7501, fill: 1 },
  { name: "Cawthra Park SS", city: "Mississauga", address: "1305 Cawthra Rd., Mississauga", weekday: 5, start: "18:00", end: "20:00", lat: 43.5762, lng: -79.5814, fill: 0.93 },
  { name: "Roberta Bondar PS", city: "Brampton", address: "30 Pantomine Blvd., Brampton", weekday: 5, start: "18:00", end: "20:00", lat: 43.6968, lng: -79.8271, fill: 0.35 },
  { name: "St. Marguerite d'Youville", city: "Brampton", address: "10815 Dixie Rd., Brampton", weekday: 5, start: "18:00", end: "20:00", lat: 43.7418, lng: -79.7112, fill: 0.55 },
  { name: "Erin Centre MS", city: "Mississauga", address: "2930 Erin Centre Blvd., Mississauga", weekday: 5, start: "20:00", end: "22:00", lat: 43.5721, lng: -79.7419, fill: 0.1 },
  { name: "St. Augustine SS", city: "Brampton", address: "27 Drinkwater Rd., Brampton", weekday: 5, start: "20:15", end: "22:00", lat: 43.6839, lng: -79.8018, fill: 0.45 },
];

const BASKETBALL_LOCATIONS: SeedLoc[] = [
  { name: "St. Marcelinus SS", city: "Mississauga", address: "730 Courtneypark Dr. W., Mississauga", weekday: 6, start: "09:00", end: "11:00", lat: 43.6294, lng: -79.7051, fill: 0.9 },
  { name: "Loyola CSS", city: "Mississauga", address: "4010 Sladeview Cres., Mississauga", weekday: 6, start: "11:00", end: "13:00", lat: 43.5581, lng: -79.7048, fill: 0.5 },
  { name: "Cardinal Ambrozic CSS", city: "Brampton", address: "10 Castle Oaks Crossing, Brampton", weekday: 6, start: "09:30", end: "11:30", lat: 43.7594, lng: -79.7218, fill: 0.2 },
  { name: "Holy Name of Mary CSS", city: "Brampton", address: "60 Bartley Bull Pkwy., Brampton", weekday: 0, start: "13:00", end: "15:00", lat: 43.6742, lng: -79.7539, fill: 1 },
];

const CAMP_LOCATIONS: SeedLoc[] = [
  { name: "Iona CSS (Camp)", city: "Mississauga", address: "1150 Central Pkwy. W., Mississauga", weekday: 1, start: "09:00", end: "16:00", entry: "Drop-off at the north doors", lat: 43.5823, lng: -79.6421, fill: 0.75 },
  { name: "Notre Dame CSS (Camp)", city: "Brampton", address: "2 Notre Dame Ave., Brampton", weekday: 1, start: "09:00", end: "16:00", lat: 43.7011, lng: -79.7392, fill: 0.3 },
];

const CAPACITY = 30;

interface PriceSeed {
  kind: "season" | "session" | "dropin";
  label: string;
  amount_cents: number;
  window_start?: string;
  window_end?: string;
}

const PICKLEBALL_PRICES: PriceSeed[] = [
  { kind: "season", label: "Full season (Sep–Jun)", amount_cents: 17500 },
  { kind: "session", label: "Session 2 (Dec–Feb)", amount_cents: 9900, window_start: "2026-12-01", window_end: "2027-02-17" },
  { kind: "session", label: "Session 3 (Feb–Jun)", amount_cents: 10900, window_start: "2027-02-24", window_end: "2027-06-02" },
  { kind: "dropin", label: "Drop-in (per night)", amount_cents: 1000 },
];

const BASKETBALL_PRICES: PriceSeed[] = [
  { kind: "season", label: "Full season (Sep–Jun)", amount_cents: 22500 },
  { kind: "dropin", label: "Drop-in (per game)", amount_cents: 1500 },
];

const CAMP_PRICES: PriceSeed[] = [
  { kind: "season", label: "Full week", amount_cents: 27500 },
  { kind: "dropin", label: "Single day", amount_cents: 6500 },
];

/**
 * Mock registrations so the finder shows its full range of availability
 * badges instead of every court reading "Open". Seeded as paid season
 * registrations, which count against every date in the season window.
 */
function mockRegistrations(sessionId: string, seasonPriceId: string, fill: number) {
  const n = Math.round(fill * CAPACITY);
  return Array.from({ length: n }, (_, i) => ({
    session_id: sessionId,
    price_option_id: seasonPriceId,
    first_name: "Seed",
    last_name: `Member ${i + 1}`,
    email: `seed+${sessionId.slice(0, 8)}-${i + 1}@example.com`,
    phone: "905-555-0100",
    age_bracket: i % 3 === 0 ? "50-64" : "65plus",
    skill_level: "Intermediate",
    amount_cents: 0,
    payment_method: "manual",
    status: "paid",
  }));
}

async function seedLocations(
  programId: string,
  locations: SeedLoc[],
  prices: PriceSeed[],
  seasonStart: string,
  seasonEnd: string
) {
  for (const loc of locations) {
    const { data: locRow, error: locErr } = await db
      .from("locations")
      .insert({
        name: loc.name,
        address: loc.address,
        city: loc.city,
        lat: loc.lat ?? null,
        lng: loc.lng ?? null,
        entry_notes: loc.entry ?? "",
        default_capacity: CAPACITY,
      })
      .select()
      .single();
    if (locErr) throw locErr;

    const { data: sessRow, error: sessErr } = await db
      .from("sessions")
      .insert({
        program_id: programId,
        location_id: locRow.id,
        weekday: loc.weekday,
        start_time: loc.start,
        end_time: loc.end,
        season_start: seasonStart,
        season_end: seasonEnd,
      })
      .select()
      .single();
    if (sessErr) throw sessErr;

    const { data: priceRows, error: priceErr } = await db
      .from("price_options")
      .insert(prices.map((p) => ({ session_id: sessRow.id, ...p })))
      .select();
    if (priceErr) throw priceErr;

    const dates = playDates(loc.weekday, seasonStart, seasonEnd).map((d) => ({
      session_id: sessRow.id,
      play_date: d,
    }));
    const { error: dateErr } = await db.from("session_dates").insert(dates);
    if (dateErr) throw dateErr;

    let booked = 0;
    if (loc.fill) {
      const seasonPrice = priceRows!.find((p) => p.kind === "season")!;
      const regs = mockRegistrations(sessRow.id, seasonPrice.id, loc.fill);
      booked = regs.length;
      if (booked > 0) {
        const { error: regErr } = await db.from("registrations").insert(regs);
        if (regErr) throw regErr;
      }
    }
    console.log(`seeded ${loc.name}: ${dates.length} dates, ${booked}/${CAPACITY} booked`);
  }
}

async function main() {
  // Wipe previous seed data so reruns (e.g. after a network failure) don't duplicate rows.
  // Child tables first to satisfy foreign keys.
  for (const table of ["registrations", "session_dates", "price_options", "sessions", "locations"]) {
    const { error } = await db.from(table).delete().not("id", "is", null);
    if (error) throw error;
    console.log(`cleared ${table}`);
  }

  // Programs
  const programs = [
    { slug: "pickleball", name: "Pickleball", description: "Leagues, games, demo days, clinics & more — for first timers, competitors, and everything in between." },
    { slug: "basketball", name: "FAITH over Fear Basketball", description: "A combination of league play, skills and basketball IQ development." },
    { slug: "summer-camp", name: "Summer Camp", description: "Discover. Learn. Play. Grow." },
  ];
  const { data: progRows, error: progErr } = await db
    .from("programs")
    .upsert(programs, { onConflict: "slug" })
    .select();
  if (progErr) throw progErr;
  const bySlug = (s: string) => progRows!.find((p) => p.slug === s)!;

  await seedLocations(bySlug("pickleball").id, PICKLEBALL_LOCATIONS, PICKLEBALL_PRICES, SEASON_START, SEASON_END);
  await seedLocations(bySlug("basketball").id, BASKETBALL_LOCATIONS, BASKETBALL_PRICES, SEASON_START, SEASON_END);
  await seedLocations(bySlug("summer-camp").id, CAMP_LOCATIONS, CAMP_PRICES, CAMP_START, CAMP_END);

  const { count } = await db.from("sessions").select("*", { count: "exact", head: true });
  console.log(`done — ${count} sessions total`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
