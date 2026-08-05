/**
 * Unfinished partner applications: the fields someone typed into
 * /partners/join and never sent. Pure helpers only - the reads and writes live
 * in src/lib/queries/application-drafts.ts and the autosave route.
 */

/** How long an unfinished application is kept before the daily cron drops it. */
export const DRAFT_RETENTION_DAYS = 30;

/**
 * Most rows the table ever holds. The autosave endpoint is public, so this is
 * what stops a script from filling the database PKLball+ shares; it is also the
 * page's read limit. Far above any plausible real volume.
 */
export const DRAFT_ROW_CAP = 500;

/**
 * The fields the autosave endpoint will accept, and the length it truncates
 * each to. Password and confirm are deliberately absent: a half-finished
 * application must never leave a credential behind. Anything not on this list
 * is ignored, so the endpoint cannot be used to write arbitrary columns.
 */
export const DRAFT_FIELDS = {
  businessName: 200,
  serviceType: 120,
  contactName: 200,
  email: 320,
  phone: 40,
  website: 500,
  address: 300,
  serviceArea: 300,
  businessNumber: 40,
  description: 1000,
} as const;

export type DraftField = keyof typeof DRAFT_FIELDS;

export const DRAFT_FIELD_LABELS: Record<DraftField, string> = {
  businessName: "Business name",
  serviceType: "Service type",
  contactName: "Contact name",
  email: "Email",
  phone: "Business phone",
  website: "Website",
  address: "Business address",
  serviceArea: "Areas served",
  businessNumber: "Business number",
  description: "What they do",
};

export const DRAFT_FIELD_ORDER = Object.keys(DRAFT_FIELDS) as DraftField[];

export type DraftValues = Partial<Record<DraftField, string>>;

/**
 * Keeps only the known fields, trimmed and truncated. Returns null when nothing
 * usable is left, which is the signal not to write a row at all - an empty
 * draft is noise, and an open endpoint should not create rows for free.
 */
export function sanitizeDraft(input: unknown): DraftValues | null {
  if (typeof input !== "object" || input === null) return null;
  const source = input as Record<string, unknown>;
  const out: DraftValues = {};
  for (const field of DRAFT_FIELD_ORDER) {
    const raw = source[field];
    if (typeof raw !== "string") continue;
    const value = raw.trim().slice(0, DRAFT_FIELDS[field]);
    if (value) out[field] = value;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** A draft key is only ever a UUID this app's own form generated. */
export function isDraftKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

export function countFilled(values: DraftValues): number {
  return DRAFT_FIELD_ORDER.filter((f) => (values[f] ?? "").length > 0).length;
}

export const DRAFT_FIELD_COUNT = DRAFT_FIELD_ORDER.length;

/**
 * The club's wall-clock date and hour for a UTC timestamp. MySQL hands back
 * TIMESTAMPs in UTC (the pool runs on `timezone: "Z"`), and staff think in
 * Toronto time, so the log converts rather than showing raw UTC.
 */
export function torontoParts(utc: string): { date: string; hour: number; label: string } {
  const at = new Date(utc.replace(" ", "T") + (utc.endsWith("Z") ? "" : "Z"));
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour"));
  return { date, hour, label: `${date} ${get("hour")}:${get("minute")}` };
}

/** Hour of the day as staff read it: "2 pm", "12 am". */
export function hourLabel(hour: number): string {
  const suffix = hour < 12 ? "am" : "pm";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

export type DraftRange = "1h" | "24h" | "7d" | "30d" | "all";

export const DRAFT_RANGES: { value: DraftRange; label: string; hours: number | null }[] = [
  { value: "1h", label: "Last hour", hours: 1 },
  { value: "24h", label: "Last 24 hours", hours: 24 },
  { value: "7d", label: "Last 7 days", hours: 24 * 7 },
  { value: "30d", label: "Last 30 days", hours: 24 * 30 },
  { value: "all", label: "All", hours: null },
];

export interface DraftFilter {
  range: DraftRange;
  /** Toronto date (YYYY-MM-DD); overrides the rolling range when set. */
  date: string | null;
  /** Toronto hour 0–23; only meaningful alongside a date. */
  hour: number | null;
}

/** Reads the filter out of the query string, falling back to the last 7 days. */
export function parseDraftFilter(params: {
  range?: string;
  date?: string;
  hour?: string;
}): DraftFilter {
  const range = DRAFT_RANGES.some((r) => r.value === params.range)
    ? (params.range as DraftRange)
    : "7d";
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : null;
  const hourNumber = Number(params.hour);
  const hour =
    params.hour !== undefined &&
    params.hour !== "" &&
    Number.isInteger(hourNumber) &&
    hourNumber >= 0 &&
    hourNumber <= 23
      ? hourNumber
      : null;
  return { range, date, hour };
}

/**
 * Whether a draft belongs in the filtered view. A chosen date wins over the
 * rolling range, so "2026-07-30 at 2 pm" means exactly that hour rather than
 * that hour within the last 7 days.
 */
export function matchesDraftFilter(updatedAt: string, filter: DraftFilter, now: Date): boolean {
  const parts = torontoParts(updatedAt);
  if (filter.date) {
    if (parts.date !== filter.date) return false;
    return filter.hour === null || parts.hour === filter.hour;
  }
  if (filter.hour !== null && parts.hour !== filter.hour) return false;
  const hours = DRAFT_RANGES.find((r) => r.value === filter.range)?.hours ?? null;
  if (hours === null) return true;
  const at = new Date(updatedAt.replace(" ", "T") + (updatedAt.endsWith("Z") ? "" : "Z"));
  return now.getTime() - at.getTime() <= hours * 3_600_000;
}

/** Plain-language summary of the active filter, for the page heading. */
export function describeDraftFilter(filter: DraftFilter): string {
  const rangeLabel = DRAFT_RANGES.find((r) => r.value === filter.range)?.label ?? "All";
  if (filter.date) {
    return filter.hour === null
      ? `On ${filter.date}`
      : `On ${filter.date}, ${hourLabel(filter.hour)}–${hourLabel((filter.hour + 1) % 24)}`;
  }
  return filter.hour === null
    ? rangeLabel
    : `${rangeLabel}, ${hourLabel(filter.hour)}–${hourLabel((filter.hour + 1) % 24)} only`;
}
