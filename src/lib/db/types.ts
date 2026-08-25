export type AgeBracket = "under18" | "18-49" | "50-64" | "65plus";
export type RegistrationStatus = "pending_payment" | "paid" | "cancelled";
export type PaymentMethod = "stripe" | "etransfer" | "manual";
export type PriceKind = "season" | "session" | "dropin";
/** See src/lib/session-date-status.ts - `full` still plays, `cancelled` does not. */
export type SessionDateStatus = "available" | "cancelled" | "full";

export const AGE_BRACKETS: { value: AgeBracket; label: string }[] = [
  { value: "under18", label: "Under 18" },
  { value: "18-49", label: "18–49" },
  { value: "50-64", label: "50–64" },
  { value: "65plus", label: "65+" },
];

export const SKILL_LEVELS = [
  "Beginner (1.0 - 2.0)",
  "Beginner Novice (2.25 - 2.75)",
  "Novice (3.0 - 3.25)",
  "Intermediate (3.5 - 3.75)",
  "Competitive (4.0+)",
  "Professional (5.0+)",
] as const;

export interface Program {
  id: string;
  slug: string;
  name: string;
  description: string;
  active: boolean;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  entry_notes: string;
  gym_notes: string;
  default_capacity: number;
}

export interface Session {
  id: string;
  program_id: string;
  location_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  season_start: string;
  season_end: string;
  capacity: number | null;
  active: boolean;
}

export interface PriceOption {
  id: string;
  session_id: string;
  kind: PriceKind;
  label: string;
  amount_cents: number;
  window_start: string | null;
  window_end: string | null;
  sale_start: string | null;
  sale_end: string | null;
}

export interface SessionDate {
  id: string;
  session_id: string;
  play_date: string;
  status: SessionDateStatus;
  /** Per-occurrence override. Null means the session's weekly time applies. */
  start_time: string | null;
  end_time: string | null;
}

export interface Registration {
  id: string;
  session_id: string;
  price_option_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD. Null on rows added before the form asked, and on some manual entries. */
  dob: string | null;
  age_bracket: AgeBracket;
  skill_level: string;
  amount_cents: number;
  payment_method: PaymentMethod;
  status: RegistrationStatus;
  stripe_checkout_id: string | null;
  etransfer_ref: string | null;
  /** Optional intake: one of `HEARD_ABOUT_OPTIONS`, or "" if not answered. */
  heard_about: string;
  /** Optional intake: the city they gave, or "" if not answered. */
  city: string;
  /**
   * Optional intake, no longer collected: the postal code the form asked for
   * before the city question replaced it. Kept for rows that already have one.
   */
  postal_code: string;
  created_at: string;
}

/**
 * The emergency contact given at registration. Its own table rather than columns
 * on `Registration` so the partner site's read of `dtl_*` does not include a
 * player's next of kin - see 0018_participant_details.sql.
 *
 * Absent for every registration taken before 2026-08-19, and for anything the
 * admin dashboard or the CSV importer wrote, so consumers must handle null.
 */
export interface ParticipantDetails {
  id: string;
  registration_id: string;
  emergency_name: string;
  emergency_phone: string;
  /** How they are related to the player, as typed: "Husband", "Neighbour". */
  emergency_relationship: string;
  /**
   * Health information, and treated differently from everything else here: shown
   * to staff on the roster, never emailed, never exported to the partner site.
   * Null means not asked or not answered - never render it as "none declared".
   */
  allergies: string | null;
  medical_notes: string | null;
  created_at: string;
}

/**
 * A promo code worth `free_nights` drop-in nights. One redemption burns one
 * use, so a code with 5 uses covers 5 separate bookings.
 */
export interface DropinCode {
  id: string;
  /** Stored uppercase. */
  code: string;
  /**
   * 'dropin' is worth ordinary nights of open play; 'dink_and_dash' is a
   * tournament entry and only redeems against a Dink & Dash night.
   */
  kind: "dropin" | "dink_and_dash";
  free_nights: number;
  uses_remaining: number;
  total_uses: number;
  expires_at: string | null;
  /** Set on auto-generated birthday codes, null on club-wide promos. */
  issued_to_email: string | null;
  note: string | null;
  active: boolean;
  created_at: string;
}

export type MemberNoteKind = "note" | "milestone" | "issue";

export const MEMBER_NOTE_KINDS: { value: MemberNoteKind; label: string }[] = [
  { value: "note", label: "Note" },
  { value: "milestone", label: "Milestone" },
  { value: "issue", label: "Issue" },
];

/**
 * A staff note about a member, kept against their email and the name it is
 * about. An empty member_name means the note predates per-person notes and
 * applies to everyone booking on that address.
 */
export interface MemberNote {
  id: string;
  member_email: string;
  member_name: string;
  kind: MemberNoteKind;
  body: string;
  author_email: string | null;
  created_at: string;
}

export interface Coach {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export type VendorStatus = "pending" | "approved" | "rejected";

export interface Vendor {
  id: string;
  user_id: string | null;
  business_name: string;
  contact_email: string;
  contact_name: string | null;
  phone: string | null;
  website: string | null;
  description: string | null;
  /** Null on vendors created before self-registration, and on admin-created ones. */
  service_type: string | null;
  address: string | null;
  service_area: string | null;
  business_number: string | null;
  status: VendorStatus;
  created_at: string;
}

/** Someone who offered to help, from the sign-up form on /volunteer. */
export interface VolunteerApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** Comma-separated roles from VOLUNTEER_ROLES. */
  roles: string;
  availability: string | null;
  experience: string | null;
  status: "new" | "contacted" | "approved" | "declined";
  notes: string | null;
  created_at: string;
}

/** A partner application someone started on /partners/join and never sent. */
export interface ApplicationDraft {
  id: string;
  draft_key: string;
  business_name: string | null;
  service_type: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  service_area: string | null;
  business_number: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export type VendorPostStatus = "draft" | "pending_approval" | "approved" | "archived";

export interface VendorPost {
  id: string;
  vendor_id: string;
  title: string;
  body: string;
  image_url: string | null;
  link_url: string | null;
  status: VendorPostStatus;
  created_at: string;
}
