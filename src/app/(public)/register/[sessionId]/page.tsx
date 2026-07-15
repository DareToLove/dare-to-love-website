import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/db/server";
import { computeSpotsByDate, regRowToCapacityInput } from "@/lib/capacity";
import { todayToronto } from "@/lib/dates";
import { formatTime } from "@/lib/queries/locations";
import { RegistrationForm, type DateTile, type PriceChoice } from "@/components/RegistrationForm";
import type { CourtInfo } from "@/components/BookingSummary";

export const metadata: Metadata = { title: "Register | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export default async function RegisterPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ cancelled?: string }>;
}) {
  const { sessionId } = await params;
  const { cancelled } = await searchParams;
  const db = getSupabaseAdmin();

  const { data: session } = await db
    .from("sessions")
    .select("*, locations(*), price_options(*)")
    .eq("id", sessionId)
    .single();
  if (!session) notFound();

  const today = todayToronto();
  const { data: dates } = await db
    .from("session_dates")
    .select("*")
    .eq("session_id", sessionId)
    .gte("play_date", today)
    .order("play_date")
    .limit(30);

  const { data: regs } = await db
    .from("registrations")
    .select("id, price_options(kind, window_start, window_end), registration_dates(session_date_id)")
    .eq("session_id", sessionId)
    .neq("status", "cancelled");

  const capacity: number = session.capacity ?? session.locations.default_capacity;

  const spotsByDate = computeSpotsByDate(
    capacity,
    (regs ?? []).map(regRowToCapacityInput),
    (dates ?? []).map((d) => ({ id: d.id, play_date: d.play_date }))
  );

  const dateTiles: DateTile[] = (dates ?? []).map((d) => {
    const left = spotsByDate.get(d.id) ?? 0;
    const available = d.status === "available" && left > 0;
    return {
      id: d.id,
      date: d.play_date,
      available,
      spotsLeft: left,
      unavailableReason: available ? null : d.status === "cancelled" ? "cancelled" : "full",
    };
  });

  const prices: PriceChoice[] = (session.price_options as PriceChoice[]).map((p) => ({
    id: p.id,
    kind: p.kind,
    label: p.label,
    amount_cents: p.amount_cents,
    window_start: p.window_start,
    window_end: p.window_end,
  }));
  // Stable order: season, sessions, dropin
  const kindOrder = { season: 0, session: 1, dropin: 2 } as const;
  prices.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.amount_cents - b.amount_cents);

  const nextAvailable = dateTiles.find((t) => t.available);
  const court: CourtInfo = {
    name: session.locations.name,
    dayLabel: DAY_LABELS[session.weekday],
    timeLabel: `${formatTime(session.start_time)}–${formatTime(session.end_time)}`,
    address: session.locations.address,
    entryNotes: session.locations.entry_notes ?? null,
    spotsLeft: nextAvailable?.spotsLeft ?? 0,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-3xl md:text-4xl uppercase">
        Register — {session.locations.name}
      </h1>
      {cancelled && (
        <p className="mt-4 border-2 border-brand p-4 text-lg">
          Your card payment wasn&apos;t completed. You can try again below or choose e-transfer.
        </p>
      )}
      <div className="mt-8">
        <RegistrationForm sessionId={sessionId} prices={prices} dates={dateTiles} court={court} />
      </div>
    </div>
  );
}
