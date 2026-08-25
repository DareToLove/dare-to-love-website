import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getMember,
  getMemberHealth,
  getMemberNotes,
  getMemberRegistrations,
} from "@/lib/queries/members";
import { createMemberNote, removeMemberNote } from "../actions";
import { formatMoney } from "@/lib/money";
import { priceBreakdownForMethod } from "@/lib/tax";
import { formatDateLong, formatTimestampToronto, todayToronto } from "@/lib/dates";
import { ageOn } from "@/lib/dob";
import { MEMBER_NOTE_KINDS, type MemberNoteKind } from "@/lib/db/types";
import { normalizeEmail, normalizeName } from "@/lib/member-key";

export const dynamic = "force-dynamic";

const KIND_STYLE: Record<MemberNoteKind, string> = {
  note: "border-ink",
  milestone: "border-go",
  issue: "border-brand",
};

export default async function MemberPage({
  params,
  searchParams,
}: {
  params: Promise<{ email: string }>;
  searchParams: Promise<{ name?: string; error?: string }>;
}) {
  const { email: raw } = await params;
  const { name: nameParam, error } = await searchParams;
  const email = normalizeEmail(decodeURIComponent(raw));
  // The address alone is a household, not a person: a parent books each of
  // their kids on it. Without a name there is nobody to show.
  const name = normalizeName(nameParam ?? "");
  if (!name) notFound();

  const member = await getMember(email, name);
  if (!member) notFound();

  const [registrations, notes, health] = await Promise.all([
    getMemberRegistrations(email, name),
    getMemberNotes(email, name),
    getMemberHealth(email, name),
  ]);
  const age = member.dob ? ageOn(member.dob, todayToronto()) : null;

  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";

  return (
    <div className="max-w-4xl">
      <Link href="/admin/members" className="text-lg underline underline-offset-4">
        ← All members
      </Link>

      <h1 className="font-display text-3xl uppercase mt-3 mb-2">{member.name}</h1>
      <p className="text-lg">
        {member.email} · {member.phone}
      </p>
      <p className="text-lg">
        {member.dob
          ? `Born ${formatDateLong(member.dob)}${age !== null ? ` · ${age} years old` : ""}`
          : `Age group ${member.age_bracket} · no birth date on file`}
        {member.skill_level && ` · ${member.skill_level}`}
      </p>
      <p className="text-lg mt-2">
        <strong>{member.registrations}</strong> bookings at {member.locations}
        {member.cancelled > 0 && ` (${member.cancelled} cancelled)`} ·{" "}
        {formatMoney(member.paid_cents)} paid before HST
        {member.owing_cents > 0 && (
          <strong className="text-brand">
            {" "}
            · {formatMoney(member.owing_cents)} outstanding before HST
          </strong>
        )}
      </p>
      <p className="text-base text-ink/70">
        First booked {formatTimestampToronto(member.first_registered)} · last{" "}
        {formatTimestampToronto(member.last_registered)}
      </p>

      {/* Health. Its own panel rather than a line in the header: staff open this
          page to look somebody up, and on the night it matters they are reading
          in a hurry. Absent is printed as "Not on file" and never as "none" -
          an unanswered question and a healthy player look identical here. */}
      <h2 className="font-display text-2xl uppercase mt-10 mb-2">Health</h2>
      <div className="border-2 border-ink p-4">
        {health ? (
          <>
            <div className="border-l-4 border-brand pl-3 space-y-2">
              <p className="text-lg">
                <strong className="uppercase text-base tracking-wide">Allergies:</strong>{" "}
                {health.allergies ?? <span className="text-ink/50">Not on file</span>}
              </p>
              <p className="text-lg">
                <strong className="uppercase text-base tracking-wide">Medical:</strong>{" "}
                {health.medical_notes ?? <span className="text-ink/50">Not on file</span>}
              </p>
            </div>
            <p className="text-base text-ink/70 mt-3">
              As declared on their {health.location} booking,{" "}
              {formatTimestampToronto(health.declared_at)}. Staff only - never emailed or exported.
            </p>
          </>
        ) : (
          <p className="text-lg text-ink/50">
            Nothing on file. They have not been asked, or chose not to answer - this is not the
            same as having nothing to declare.
          </p>
        )}
      </div>

      {/* Notes */}
      <h2 className="font-display text-2xl uppercase mt-10 mb-2">Staff notes</h2>
      <p className="text-lg mb-4">
        For anything the rest of the staff should know - a graduation to congratulate, a problem at
        a court, an injury to watch for. Everyone with admin access can read these.
      </p>

      {error && (
        <p role="alert" className="mb-4 border-2 border-brand text-brand font-bold p-4 text-lg">
          {error}
        </p>
      )}

      <form action={createMemberNote} className="border-2 border-ink p-4 mb-6">
        <input type="hidden" name="memberEmail" value={member.email} />
        <input type="hidden" name="memberName" value={member.name_key} />
        <div className="mb-3">
          <label className="block font-bold text-lg mb-1" htmlFor="body">Note</label>
          <textarea id="body" name="body" rows={3} required
            placeholder="Graduating from Erindale in June - mention it at the June 12 night."
            className={inputCls} />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block font-bold text-lg mb-1" htmlFor="kind">Kind</label>
            <select id="kind" name="kind" className="min-h-12 border-2 border-ink px-3 text-lg">
              {MEMBER_NOTE_KINDS.map((k) => (
                <option key={k.value} value={k.value}>{k.label}</option>
              ))}
            </select>
          </div>
          <button className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
            Save note
          </button>
        </div>
      </form>

      <ul className="space-y-3">
        {notes.map((n) => (
          <li key={n.id} className={`border-2 p-4 ${KIND_STYLE[n.kind]}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <strong className="text-lg">
                {MEMBER_NOTE_KINDS.find((k) => k.value === n.kind)?.label ?? n.kind}
                {/* Written before notes knew which person they were about. */}
                {n.member_name === "" && (
                  <span className="font-normal text-base text-ink/70"> · everyone at this address</span>
                )}
              </strong>
              <span className="text-base text-ink/70">
                {formatTimestampToronto(n.created_at)}
                {n.author_email && ` · ${n.author_email}`}
              </span>
            </div>
            <p className="text-lg mt-1 whitespace-pre-wrap">{n.body}</p>
            <form action={removeMemberNote} className="mt-2">
              <input type="hidden" name="noteId" value={n.id} />
              <input type="hidden" name="memberEmail" value={member.email} />
              <input type="hidden" name="memberName" value={member.name_key} />
              <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
                Delete
              </button>
            </form>
          </li>
        ))}
        {notes.length === 0 && <li className="text-lg">No notes yet.</li>}
      </ul>

      {/* Booking history */}
      <h2 className="font-display text-2xl uppercase mt-10 mb-4">Bookings</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-3xl border-2 border-ink">
          <thead>
            <tr>
              {["Package", "Amount paid", "Status", "Booked", "Nights"].map((h) => (
                <th key={h} className="border border-ink bg-ink text-white p-2 text-lg text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {registrations.map((r) => (
              <tr key={r.id}>
                <td className="border border-ink p-2 text-lg">
                  <strong>{r.location}</strong>
                  <span className="block text-base text-ink/70">{r.package_label}</span>
                </td>
                <td className="border border-ink p-2 text-lg whitespace-nowrap">
                  <strong>{priceBreakdownForMethod(r.amount_cents, r.payment_method).total}</strong>
                  <span className="block text-base text-ink/70">
                    {priceBreakdownForMethod(r.amount_cents, r.payment_method).detail}
                  </span>
                </td>
                <td className="border border-ink p-2 text-lg">
                  {r.status === "paid"
                    ? "Paid"
                    : r.status === "cancelled"
                      ? "cancelled"
                      : `pending (${r.payment_method}${r.etransfer_ref ? ` ${r.etransfer_ref}` : ""})`}
                </td>
                <td className="border border-ink p-2 text-base">
                  {formatTimestampToronto(r.created_at)}
                </td>
                <td className="border border-ink p-2 text-base">
                  {r.dates
                    ? r.dates.split(",").map((d) => formatDateLong(d)).join(", ")
                    : " - "}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
