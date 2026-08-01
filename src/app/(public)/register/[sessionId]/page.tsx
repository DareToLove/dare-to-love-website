import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { q, one } from "@/lib/db/mysql";
import { computeSpotsByDate } from "@/lib/capacity";
import { loadCapacityRegs } from "@/lib/queries/capacity-db";
import { todayToronto } from "@/lib/dates";
import { isPriceOptionOnSale } from "@/lib/pricing";
import { formatTime } from "@/lib/queries/locations";
import { RegistrationForm, type DateTile, type PriceChoice } from "@/components/RegistrationForm";
import type { CourtInfo } from "@/components/BookingSummary";
import { SisterSiteNote } from "@/components/SisterSiteNote";

export const metadata: Metadata = { title: "Register | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

// STRIPE DISABLED — this page also took `searchParams: Promise<{ cancelled?: string }>`
// to show a notice when Stripe checkout was abandoned.
export default async function RegisterPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;

  const session = await one<{
    weekday: number;
    start_time: string;
    end_time: string;
    capacity: number | null;
    loc_name: string;
    loc_address: string;
    loc_entry_notes: string | null;
    loc_default_capacity: number;
  }>(
    `SELECT s.weekday, s.startTime AS start_time, s.endTime AS end_time, s.capacity,
            l.name AS loc_name, l.address AS loc_address, l.entryNotes AS loc_entry_notes,
            l.defaultCapacity AS loc_default_capacity
       FROM dtl_sessions s JOIN dtl_locations l ON l.id = s.locationId
      WHERE s.id = ?`,
    [sessionId]
  );
  if (!session) notFound();

  const today = todayToronto();
  const dates = await q<{ id: string; play_date: string; status: string }>(
    `SELECT CAST(id AS CHAR) AS id, playDate AS play_date, status
       FROM dtl_session_dates
      WHERE sessionId = ? AND playDate >= ?
      ORDER BY playDate LIMIT 30`,
    [sessionId, today]
  );

  const regs = await loadCapacityRegs([sessionId]);

  const capacity: number = session.capacity ?? session.loc_default_capacity;

  const spotsByDate = computeSpotsByDate(
    capacity,
    regs,
    dates.map((d) => ({ id: d.id, play_date: d.play_date }))
  );

  const dateTiles: DateTile[] = dates.map((d) => {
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

  const priceRows = await q<PriceChoice>(
    `SELECT CAST(id AS CHAR) AS id, kind, label, amountCents AS amount_cents,
            windowStart AS window_start, windowEnd AS window_end,
            saleStart AS sale_start, saleEnd AS sale_end
       FROM dtl_price_options WHERE sessionId = ?`,
    [sessionId]
  );
  const prices: PriceChoice[] = priceRows.filter((p) => isPriceOptionOnSale(p, today));
  // Stable order: season, sessions, dropin
  const kindOrder = { season: 0, session: 1, dropin: 2 } as const;
  prices.sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.amount_cents - b.amount_cents);

  const nextAvailable = dateTiles.find((t) => t.available);
  const court: CourtInfo = {
    name: session.loc_name,
    dayLabel: DAY_LABELS[session.weekday],
    timeLabel: `${formatTime(session.start_time)}–${formatTime(session.end_time)}`,
    address: session.loc_address,
    entryNotes: session.loc_entry_notes ?? null,
    spotsLeft: nextAvailable?.spotsLeft ?? 0,
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-3xl md:text-4xl uppercase">
        Register: {session.loc_name}
      </h1>
      {/* STRIPE DISABLED — ?cancelled=1 was the Stripe checkout cancel_url:
      {cancelled && (
        <p className="mt-4 border-2 border-brand p-4 text-lg">
          Your card payment wasn&apos;t completed. You can try again below or choose e-transfer.
        </p>
      )} */}
      <SisterSiteNote className="mt-6" />
      <div className="mt-8">
        {prices.length > 0 ? (
          <RegistrationForm sessionId={sessionId} prices={prices} dates={dateTiles} court={court} />
        ) : (
          <p className="rounded-xl border-2 border-ink bg-court p-6 text-xl">
            Registration packages are not on sale right now. Please check back soon.
          </p>
        )}
      </div>
    </div>
  );
}
