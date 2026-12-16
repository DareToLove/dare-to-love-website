import "server-only";
import { isPaddleChoice, paddleNote } from "@/lib/paddle";
import { q, one } from "@/lib/db/mysql";
import { formatTime } from "@/lib/queries/locations";
import type { PaymentMethod, PriceKind, RegistrationStatus } from "@/lib/db/types";
import { formatEmergencyContact } from "@/lib/emergency-contact";
import { activeSub, subIsFilled, type NightSub } from "@/lib/night-sub";
import { bracketFromDob } from "@/lib/dob";
import { todayToronto } from "@/lib/dates";
import { subsForNight } from "@/lib/queries/night-subs";

export interface RosterPlayer {
  registrationId: string;
  name: string;
  email: string;
  skill: string;
  status: RegistrationStatus;
  method: PaymentMethod;
  phone: string;
  ageBracket: string;
  /**
   * Who to call if this player gets hurt, already formatted for display, or null
   * when the registration predates the form asking - see
   * 0018_participant_details.sql. Carried on the roster because the side of a
   * gym at 9pm is the one place it is ever needed and the one place nobody can
   * go looking it up.
   */
  emergencyContact: string | null;
  /**
   * What the player declared about their health, or null when they were never
   * asked or chose not to say. Never render null as "none" - the club cannot
   * tell a healthy player from an unanswered question.
   */
  allergies: string | null;
  medicalNotes: string | null;
  /**
   * Whose seat this is, when a sub is standing in it. The row's details are the
   * sub's - they are the person in the gym - and this names the bundler who
   * bought the seat, which is the fact an ambassador needs when the sub does not
   * turn up either.
   */
  subFor: string | null;
  /**
   * Which package this seat was sold under. On the night it answers the
   * question staff ask at the door - is this one a drop-in or somebody paid up
   * for the season - and it is already the fact that decides whether the
   * booking covers this date at all (see the filter below).
   */
  purchase: PriceKind;
  /** Set when the seat is a Dink & Dash tournament entry (a drop-in package). */
  dinkAndDash: boolean;
  /** "Paddle rental paid ($15.00)" and the like, or null when they bring their own. */
  paddle: string | null;
}

export interface LocationRoster {
  sessionId: string;
  sessionDateId: string;
  locationName: string;
  timeLabel: string;
  coachNames: string[];
  capacity: number;
  players: RosterPlayer[];
  /** Pickleball, Basketball, and so on: one venue can host either. */
  programName: string;
}

/** One playable night, with the times it actually runs at. */
interface DateRow {
  id: string;
  session_id: string;
  play_date: string;
  start_time: string;
  end_time: string;
  capacity: number | null;
  loc_name: string;
  loc_default_capacity: number;
  program_name: string;
}

// A night can be moved on its own, so its own times win over the weekly ones.
const DATE_COLS = `CAST(d.id AS CHAR) AS id, CAST(d.sessionId AS CHAR) AS session_id,
  d.playDate AS play_date,
  COALESCE(d.startTime, s.startTime) AS start_time,
  COALESCE(d.endTime, s.endTime) AS end_time,
  s.capacity, l.name AS loc_name, l.defaultCapacity AS loc_default_capacity,
  pr.name AS program_name`;

const DATE_FROM = `FROM dtl_session_dates d
  JOIN dtl_sessions s ON s.id = d.sessionId
  JOIN dtl_locations l ON l.id = s.locationId
  JOIN dtl_programs pr ON pr.id = s.programId`;

/**
 * Who is expected on one specific night: drop-ins who picked it, plus
 * season/session holders whose window covers it.
 */
async function playersOn(date: DateRow): Promise<RosterPlayer[]> {
  const subs = await subsForNight(date.id);
  const subsBySeat = new Map<string, NightSub[]>();
  for (const s of subs) {
    subsBySeat.set(s.registration_id, [...(subsBySeat.get(s.registration_id) ?? []), s]);
  }

  const regs = await q<{
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    skill_level: string;
    status: string;
    payment_method: string;
    phone: string;
    age_bracket: string;
    emergency_name: string | null;
    emergency_phone: string | null;
    emergency_relationship: string | null;
    kind: string;
    dink_and_dash: number;
    window_start: string | null;
    window_end: string | null;
    date_ids: string | null;
    allergies: string | null;
    medical_notes: string | null;
    paddle_choice: string | null;
    paddle_rental_cents: number | null;
  }>(
    `SELECT CAST(r.id AS CHAR) AS id, r.firstName AS first_name, r.lastName AS last_name,
            r.email, r.skillLevel AS skill_level,
            r.status, r.paymentMethod AS payment_method, r.phone, r.ageBracket AS age_bracket,
            pd.emergencyName AS emergency_name, pd.emergencyPhone AS emergency_phone,
            pd.emergencyRelationship AS emergency_relationship,
            pd.allergies, ANY_VALUE(pd.medicalNotes) AS medical_notes,
            po.kind, po.dinkAndDash AS dink_and_dash,
            po.windowStart AS window_start, po.windowEnd AS window_end,
            GROUP_CONCAT(rd.sessionDateId) AS date_ids,
            pp.choice AS paddle_choice, pp.rentalCents AS paddle_rental_cents
       FROM dtl_registrations r
       JOIN dtl_price_options po ON po.id = r.priceOptionId
       LEFT JOIN dtl_registration_dates rd ON rd.registrationId = r.id
       -- LEFT: most rows written before 2026-08-19 have no contact on file, and
       -- they must still appear on the roster the coach carries.
       LEFT JOIN dtl_participant_details pd ON pd.registrationId = r.id
       LEFT JOIN dtl_registration_paddles pp ON pp.registrationId = r.id
      WHERE r.sessionId = ? AND r.status <> 'cancelled'
      -- The pd columns are listed rather than left to functional dependency on
      -- r.id: ONLY_FULL_GROUP_BY does not always infer it across a LEFT JOIN.
      -- medicalNotes is the exception: it is TEXT, and grouping on it would make
      -- every roster read sort a blob. There is at most one pd row per
      -- registration, so ANY_VALUE is the whole value, not an arbitrary one.
      GROUP BY r.id, po.kind, po.dinkAndDash, po.windowStart, po.windowEnd,
               pd.emergencyName, pd.emergencyPhone, pd.emergencyRelationship,
               pd.allergies, pp.choice, pp.rentalCents`,
    [date.session_id]
  );

  return regs
    .filter((r) => {
      if (r.kind === "dropin") {
        const ids = r.date_ids ? r.date_ids.split(",") : [];
        return ids.includes(date.id);
      }
      const startsOk = !r.window_start || r.window_start <= date.play_date;
      const endsOk = !r.window_end || r.window_end >= date.play_date;
      return startsOk && endsOk;
    })
    .map((r) => {
      const bought = `${r.first_name} ${r.last_name}`;
      const paddle = isPaddleChoice(r.paddle_choice) ? paddleNote(r.paddle_choice, r.paddle_rental_cents ?? 0) : null;
      const sub = activeSub(subsBySeat.get(r.id) ?? []);
      // A filled sub replaces the details on this row rather than adding a row.
      // The seat was already sold and already counted, and the emergency
      // contact and health answers a coach needs are the ones belonging to the
      // person who is actually going to be standing on the court.
      if (sub && subIsFilled(sub)) {
        return {
          registrationId: r.id,
          name: `${sub.first_name} ${sub.last_name}`,
          email: sub.email,
          skill: sub.skill_level,
          status: r.status as RegistrationStatus,
          method: r.payment_method as PaymentMethod,
          phone: sub.phone,
          // The sub's own bracket, from the date of birth they gave. Falling
          // back to the seat's would print the bundler's age against the sub's
          // name, which is worse than printing nothing.
          ageBracket: (sub.dob && bracketFromDob(sub.dob, todayToronto())) || "",
          emergencyContact: formatEmergencyContact({
            name: sub.emergency_name,
            phone: sub.emergency_phone,
            relationship: sub.emergency_relationship,
          }),
          allergies: sub.allergies,
          medicalNotes: sub.medical_notes,
          subFor: bought,
          // The seat's package, not the sub's: the sub bought nothing.
          purchase: r.kind as PriceKind,
          dinkAndDash: Boolean(r.dink_and_dash),
          paddle,
        };
      }
      return {
        registrationId: r.id,
        name: bought,
        email: r.email,
        skill: r.skill_level,
        status: r.status as RegistrationStatus,
        method: r.payment_method as PaymentMethod,
        phone: r.phone,
        ageBracket: r.age_bracket,
        emergencyContact: formatEmergencyContact({
          name: r.emergency_name,
          phone: r.emergency_phone,
          relationship: r.emergency_relationship,
        }),
        allergies: r.allergies,
        medicalNotes: r.medical_notes,
        subFor: null,
        purchase: r.kind as PriceKind,
        dinkAndDash: Boolean(r.dink_and_dash),
        paddle,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function toRoster(date: DateRow, players: RosterPlayer[], coachNames: string[]): LocationRoster {
  return {
    sessionId: date.session_id,
    sessionDateId: date.id,
    locationName: date.loc_name,
    timeLabel: `${formatTime(date.start_time)}–${formatTime(date.end_time)}`,
    coachNames,
    capacity: date.capacity ?? date.loc_default_capacity,
    players,
    programName: date.program_name,
  };
}

async function coachesFor(sessionDateId: string): Promise<string[]> {
  const rows = await q<{ name: string }>(
    `SELECT c.name FROM dtl_coach_assignments ca
       JOIN dtl_coaches c ON c.id = ca.coachId
      WHERE ca.sessionDateId = ?`,
    [sessionDateId]
  );
  return rows.map((c) => c.name);
}

/**
 * Rosters for every location playing on the given date (YYYY-MM-DD).
 *
 * `<> 'cancelled'` rather than `= 'available'`: a night marked full is still
 * being played, and the people on it are exactly the people who need printing.
 */
export async function getRosterForDate(date: string): Promise<LocationRoster[]> {
  const dateRows = await q<DateRow>(
    `SELECT ${DATE_COLS} ${DATE_FROM} WHERE d.playDate = ? AND d.status <> 'cancelled'`,
    [date]
  );
  if (!dateRows.length) return [];

  const out: LocationRoster[] = [];
  for (const d of dateRows) {
    out.push(toRoster(d, await playersOn(d), await coachesFor(d.id)));
  }
  return out.sort((a, b) => a.timeLabel.localeCompare(b.timeLabel));
}

/** The roster for one night, for the admin calendar's view panel. */
export async function getRosterForSessionDate(
  sessionDateId: string
): Promise<(LocationRoster & { playDate: string }) | null> {
  const date = await one<DateRow>(
    `SELECT ${DATE_COLS} ${DATE_FROM} WHERE d.id = ?`,
    [sessionDateId]
  );
  if (!date) return null;
  const roster = toRoster(date, await playersOn(date), await coachesFor(date.id));
  return { ...roster, playDate: date.play_date };
}
