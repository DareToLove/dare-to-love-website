export type AgeBracket = "under18" | "18-49" | "50-64" | "65plus";
export type RegistrationStatus = "pending_payment" | "paid" | "cancelled";
// "stripe" is kept only so historical rows still parse — STRIPE DISABLED, no
// new registration is written with it.
export type PaymentMethod = "stripe" | "etransfer" | "manual";
export type PriceKind = "season" | "session" | "dropin";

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
  status: "available" | "cancelled";
}

export interface Registration {
  id: string;
  session_id: string;
  price_option_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  age_bracket: AgeBracket;
  skill_level: string;
  amount_cents: number;
  payment_method: PaymentMethod;
  status: RegistrationStatus;
  stripe_checkout_id: string | null;
  etransfer_ref: string | null;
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
