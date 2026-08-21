export function playDates(weekday: number, start: string, end: string): string[] {
  const out: string[] = [];
  const d = new Date(start + "T00:00:00Z");
  const stop = new Date(end + "T00:00:00Z");
  while (d <= stop) {
    if (d.getUTCDay() === weekday) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Today's date (YYYY-MM-DD) in the club's timezone. */
export function todayToronto(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date());
}

/** A YYYY-MM-DD date shifted by whole days, still YYYY-MM-DD. */
export function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDateLong(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** A MySQL TIMESTAMP string ('2026-07-31 02:51:56') as a real UTC Date. */
export function parseUtcTimestamp(utc: string): Date {
  const s = utc.replace(" ", "T");
  return new Date(s.endsWith("Z") ? s : s + "Z");
}

/**
 * A stored UTC timestamp as staff read it: "Jul 31, 2026, 10:51 pm".
 * The pool runs on `timezone: "Z"`, so everything in the DB is UTC while the
 * club thinks in Toronto time.
 */
export function formatTimestampToronto(utc: string): string {
  return parseUtcTimestamp(utc)
    .toLocaleString("en-CA", {
      timeZone: "America/Toronto",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/\b([ap])\.?m\.?/i, (m) => m.replace(/\./g, "").toLowerCase());
}

/** How far Toronto is from UTC, in minutes, at a given instant (DST-aware). */
function torontoOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const asIfUtc = Date.UTC(
    get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")
  );
  return (asIfUtc - at.getTime()) / 60000;
}

/**
 * A Toronto wall-clock day boundary as a UTC timestamp MySQL can compare
 * against `dtl_registrations.createdAt`. `edge: "end"` gives the last instant of
 * that day. Returns null for anything that isn't a YYYY-MM-DD date.
 *
 * Two passes: the first guesses the offset from the naive instant, the second
 * re-reads it at the corrected instant so DST changeover days land right.
 */
export function torontoDayBoundaryUtc(
  isoDate: string,
  edge: "start" | "end" = "start"
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const naive = Date.parse(isoDate + (edge === "end" ? "T23:59:59Z" : "T00:00:00Z"));
  if (Number.isNaN(naive)) return null;
  let ts = naive;
  for (let i = 0; i < 2; i++) ts = naive - torontoOffsetMinutes(new Date(ts)) * 60000;
  return new Date(ts).toISOString().slice(0, 19).replace("T", " ");
}
