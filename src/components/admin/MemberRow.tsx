"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { getMemberDetail, type MemberDetail } from "@/app/admin/(dashboard)/members/actions";
import type { MemberSummary } from "@/lib/queries/members";
import { memberHref } from "@/lib/member-key";
import { MEMBER_NOTE_KINDS, type MemberNoteKind } from "@/lib/db/types";
import type { SanctionLevel } from "@/lib/sanctions";
import { formatMoney } from "@/lib/money";
import { priceBreakdownForMethod } from "@/lib/tax";
import { formatDateLong, formatTimestampToronto } from "@/lib/dates";
import { CopyButton } from "@/components/CopyButton";

const KIND_STYLE: Record<MemberNoteKind, string> = {
  note: "border-ink",
  milestone: "border-go",
  issue: "border-brand",
};

const cell = "border border-ink p-2 text-lg align-top";

/**
 * One person in the member list. The row is the summary; opening it drops down
 * everything they have booked and everything staff have written about them, so
 * the answer to "who is this and what have they done" needs no second page.
 *
 * The detail is fetched when the row is first opened rather than with the list:
 * most rows are never opened, and loading every member's history to render a
 * table nobody unfolds would cost a query per member.
 */
export function MemberRow({
  member,
  age,
  sanction = null,
}: {
  member: MemberSummary;
  age: number | null;
  /** What is in force against them, or null. Shown beside the name. */
  sanction?: SanctionLevel | null;
}) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const [loading, startLoading] = useTransition();

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && !detail) {
      startLoading(async () => {
        setDetail(await getMemberDetail(member.email, member.name_key));
      });
    }
  }

  const href = memberHref(member.email, member.name_key);

  return (
    <>
      <tr className={open ? "bg-court/40" : undefined}>
        <td className={cell}>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="w-full text-left font-bold underline underline-offset-4 min-h-12"
          >
            <span aria-hidden="true" className="inline-block w-5">
              {open ? "▾" : "▸"}
            </span>
            {member.name}
          </button>
          {sanction && (
            <span
              className={`rounded-full mt-1 inline-block border-2 px-2 text-base font-bold ${
                sanction === "banned"
                  ? "border-brand text-brand"
                  : "border-ink text-ink"
              }`}
            >
              {sanction === "banned" ? "Banned" : "Warning"}
            </span>
          )}
          <span className="block text-base text-ink/70">{member.email}</span>
          <span className="block text-base text-ink/70">{member.locations}</span>
        </td>
        <td className={cell}>
          {age !== null ? age : <span className="text-ink/70">{member.age_bracket}</span>}
        </td>
        <td className={cell}>
          {member.registrations}
          {member.cancelled > 0 && (
            <span className="block text-base text-ink/70">{member.cancelled} cancelled</span>
          )}
        </td>
        <td className={`${cell} tabular-nums`}>{formatMoney(member.paid_cents)}</td>
        <td className={`${cell} tabular-nums ${member.owing_cents > 0 ? "text-brand font-bold" : ""}`}>
          {formatMoney(member.owing_cents)}
        </td>
        <td className={`${cell} text-base`}>{formatTimestampToronto(member.last_registered)}</td>
        <td className={cell}>
          {member.notes > 0 ? member.notes : " - "}
          {member.issues > 0 && (
            <strong className="block text-base text-brand">
              {member.issues} issue{member.issues === 1 ? "" : "s"}
            </strong>
          )}
        </td>
      </tr>

      {open && (
        <tr>
          <td colSpan={7} className="border border-ink bg-court/20 p-4">
            <p className="text-lg">
              {member.phone}
              {member.skill_level && ` · ${member.skill_level}`} · first booked{" "}
              {formatTimestampToronto(member.first_registered)}
            </p>

            <h3 className="font-bold text-xl mt-4">Past registrations</h3>
            {loading && !detail && <p className="text-lg mt-1">Loading…</p>}
            {detail && detail.registrations.length === 0 && (
              <p className="text-lg mt-1">Nothing booked yet.</p>
            )}
            {detail && detail.registrations.length > 0 && (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-2 border-ink text-base">
                  <thead>
                    <tr>
                      {["Package", "Amount", "Status", "Booked", "Nights"].map((h) => (
                        <th key={h} className="border border-ink bg-ink text-white p-2 text-left">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.registrations.map((r) => (
                      <tr key={r.id}>
                        <td className="border border-ink p-2">
                          <strong>{r.location}</strong>
                          <span className="block text-ink/70">{r.package_label}</span>
                        </td>
                        <td className="border border-ink p-2 whitespace-nowrap">
                          <strong>
                            {priceBreakdownForMethod(r.amount_cents, r.payment_method).total}
                          </strong>
                          <span className="block text-base text-ink/70">
                            {priceBreakdownForMethod(r.amount_cents, r.payment_method).detail}
                          </span>
                        </td>
                        <td className="border border-ink p-2">
                          {r.status === "paid" ? (
                            "Paid"
                          ) : r.status === "cancelled" ? (
                            "Cancelled"
                          ) : (
                            <>
                              <span>Pending ({r.payment_method})</span>
                              {r.etransfer_ref && (
                                <span className="mt-2 flex flex-col items-start gap-2">
                                  <strong>{r.etransfer_ref}</strong>
                                  <CopyButton value={r.etransfer_ref} label="Copy ref" />
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="border border-ink p-2">
                          {formatTimestampToronto(r.created_at)}
                        </td>
                        <td className="border border-ink p-2">
                          {r.dates
                            ? r.dates.split(",").map((d) => formatDateLong(d)).join(", ")
                            : " - "}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h3 className="font-bold text-xl mt-5">Staff notes</h3>
            {loading && !detail && <p className="text-lg mt-1">Loading…</p>}
            {detail && detail.notes.length === 0 && <p className="text-lg mt-1">No notes yet.</p>}
            <ul className="space-y-2 mt-2">
              {detail?.notes.map((n) => (
                <li key={n.id} className={`rounded-xl border-2 p-3 bg-white ${KIND_STYLE[n.kind]}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <strong className="text-lg">
                      {MEMBER_NOTE_KINDS.find((k) => k.value === n.kind)?.label ?? n.kind}
                      {/* Written before notes knew which person they were about. */}
                      {n.member_name === "" && (
                        <span className="font-normal text-base text-ink/70">
                          {" "}
                          · everyone at this address
                        </span>
                      )}
                    </strong>
                    <span className="text-base text-ink/70">
                      {formatTimestampToronto(n.created_at)}
                      {n.author_email && ` · ${n.author_email}`}
                    </span>
                  </div>
                  <p className="text-lg mt-1 whitespace-pre-wrap">{n.body}</p>
                </li>
              ))}
            </ul>

            <Link
              href={href}
              className="inline-block mt-4 min-h-12 content-center text-lg underline underline-offset-4"
            >
              Open full profile to add a note →
            </Link>
          </td>
        </tr>
      )}
    </>
  );
}
