/**
 * Seed script: programs, 18 pickleball locations/sessions from the old site,
 * price options, and generated session_dates.
 *
 * Run: npm run seed   (requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local)
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { playDates } from "../src/lib/dates";

// Minimal .env.local loader (avoid dotenv dep)
const envPath = resolve(process.cwd(), ".env.local");
if (existsSync(envPath)) {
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
}

const PICKLEBALL_LOCATIONS: SeedLoc[] = [
  { name: "St. Roch (Mondays)", city: "Brampton", address: "200 Valleyway Dr., Brampton", weekday: 1, start: "18:15", end: "20:00" },
  { name: "St. Francis Xavier", city: "Mississauga", address: "50 Bristol Rd. W., Mississauga", weekday: 1, start: "18:15", end: "20:00" },
  { name: "Chinguacousy SS", city: "Brampton", address: "1370 Williams Pkwy., Brampton", weekday: 1, start: "18:00", end: "20:00" },
  { name: "Lorne Park SS", city: "Mississauga", address: "1324 Lorne Park Ave., Mississauga", weekday: 2, start: "18:00", end: "20:00", entry: "Enter doors #23", lat: 43.5307, lng: -79.5983 },
  { name: "Ruth Thompson MS", city: "Mississauga", address: "5605 Freshwater Dr., Mississauga", weekday: 2, start: "18:00", end: "20:00" },
  { name: "Lisgar MS", city: "Mississauga", address: "6265 Lisgar Dr., Mississauga", weekday: 2, start: "18:00", end: "20:00" },
  { name: "St. Alphonsa CES", city: "Brampton", address: "65 Brisdale Dr., Brampton", weekday: 2, start: "18:15", end: "20:00" },
  { name: "St. Julia CES", city: "Mississauga", address: "6770 Historic Trail, Mississauga", weekday: 3, start: "18:15", end: "20:00" },
  { name: "Our Lady of Mount Carmel", city: "Mississauga", address: "3700 Trelawny Circle, Mississauga", weekday: 3, start: "18:15", end: "20:00" },
  { name: "Rick Hansen SS", city: "Mississauga", address: "1150 Dream Crest Rd., Mississauga", weekday: 3, start: "20:00", end: "22:00" },
  { name: "St. Michael CES", city: "Bolton", address: "308 Columbia Way, Bolton", weekday: 3, start: "20:15", end: "22:00" },
  { name: "Father Daniel Zion", city: "Brampton", address: "60 Daviselm Dr., Brampton", weekday: 4, start: "18:15", end: "20:00" },
  { name: "St. Roch (Thursdays)", city: "Brampton", address: "200 Valleyway Dr., Brampton", weekday: 4, start: "20:15", end: "22:00" },
  { name: "Cawthra Park SS", city: "Mississauga", address: "1305 Cawthra Rd., Mississauga", weekday: 5, start: "18:00", end: "20:00" },
  { name: "Roberta Bondar PS", city: "Brampton", address: "30 Pantomine Blvd., Brampton", weekday: 5, start: "18:00", end: "20:00" },
  { name: "St. Marguerite d'Youville", city: "Brampton", address: "10815 Dixie Rd., Brampton", weekday: 5, start: "18:00", end: "20:00" },
  { name: "Erin Centre MS", city: "Mississauga", address: "2930 Erin Centre Blvd., Mississauga", weekday: 5, start: "20:00", end: "22:00" },
  { name: "St. Augustine SS", city: "Brampton", address: "27 Drinkwater Rd., Brampton", weekday: 5, start: "20:15", end: "22:00" },
];

async function main() {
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
  const pickleball = progRows!.find((p) => p.slug === "pickleball")!;

  for (const loc of PICKLEBALL_LOCATIONS) {
    const { data: locRow, error: locErr } = await db
      .from("locations")
      .insert({
        name: loc.name,
        address: loc.address,
        city: loc.city,
        lat: loc.lat ?? null,
        lng: loc.lng ?? null,
        entry_notes: loc.entry ?? "",
        default_capacity: 30,
      })
      .select()
      .single();
    if (locErr) throw locErr;

    const { data: sessRow, error: sessErr } = await db
      .from("sessions")
      .insert({
        program_id: pickleball.id,
        location_id: locRow.id,
        weekday: loc.weekday,
        start_time: loc.start,
        end_time: loc.end,
        season_start: SEASON_START,
        season_end: SEASON_END,
      })
      .select()
      .single();
    if (sessErr) throw sessErr;

    const { error: priceErr } = await db.from("price_options").insert([
      { session_id: sessRow.id, kind: "season", label: "Full season (Sep–Jun)", amount_cents: 17500 },
      { session_id: sessRow.id, kind: "session", label: "Session 2 (Dec–Feb)", amount_cents: 9900, window_start: "2026-12-01", window_end: "2027-02-17" },
      { session_id: sessRow.id, kind: "session", label: "Session 3 (Feb–Jun)", amount_cents: 10900, window_start: "2027-02-24", window_end: "2027-06-02" },
      { session_id: sessRow.id, kind: "dropin", label: "Drop-in (per night)", amount_cents: 1000 },
    ]);
    if (priceErr) throw priceErr;

    const dates = playDates(loc.weekday, SEASON_START, SEASON_END).map((d) => ({
      session_id: sessRow.id,
      play_date: d,
    }));
    const { error: dateErr } = await db.from("session_dates").insert(dates);
    if (dateErr) throw dateErr;
    console.log(`seeded ${loc.name}: ${dates.length} dates`);
  }

  const { count } = await db.from("sessions").select("*", { count: "exact", head: true });
  console.log(`done — ${count} sessions total`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
