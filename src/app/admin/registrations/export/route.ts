import { NextRequest, NextResponse } from "next/server";
import { currentUser, requestActor } from "@/lib/auth";
import { csvCell } from "@/lib/csv";
import { recordSecurityEvent } from "@/lib/queries/security-events";
import { q } from "@/lib/db/mysql";
import { formatTimestampToronto, torontoDayBoundaryUtc } from "@/lib/dates";
import { AGE_BRACKETS } from "@/lib/db/types";

export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || u.role !== "admin" || u.mustChangePassword)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("q");
  const status = searchParams.get("status");
  const session = searchParams.get("session");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const oldestFirst = searchParams.get("sort") === "oldest";
  const waiverMissing = searchParams.get("waiver") === "missing";
  // The segments Lillian asked for on 2026-08-29: age band, area, and the skill
  // band a night is pitched at. Age is never stored as a number - it is derived
  // from the date of birth on every read - so a band exported today is a band
  // that is true today, which is the whole complaint about the old spreadsheet.
  const bracket = searchParams.get("bracket");
  const city = searchParams.get("city");
  const region = searchParams.get("region");
  const country = searchParams.get("country");
  const skill = searchParams.get("skill");

  let sql = `SELECT r.firstName AS first_name, r.lastName AS last_name, r.email, r.phone,
                    DATE_FORMAT(r.dob, '%Y-%m-%d') AS dob,
                    r.ageBracket AS age_bracket, r.skillLevel AS skill_level,
                    r.city, r.region, r.country, r.postalCode AS postal_code,
                    l.name AS location, COALESCE(r.packageLabel, po.label) AS package, r.amountCents AS amount_cents,
                    r.paymentMethod AS payment_method, r.status, r.etransferRef AS etransfer_ref,
                    r.createdAt AS created_at,
                    r.deletedAt AS deleted_at,
                    DATE_FORMAT(r.refundGivenOn, '%Y-%m-%d') AS refund_given_on,
                    r.refundAmountCents AS refund_amount_cents,
                    r.refundReference AS refund_reference, r.refundRecordedBy AS refund_recorded_by,
                    r.waiverAcceptedAt AS waiver_accepted_at
               FROM dtl_registrations r
               JOIN dtl_sessions s ON s.id = r.sessionId
               JOIN dtl_locations l ON l.id = s.locationId
               JOIN dtl_price_options po ON po.id = r.priceOptionId
              WHERE r.deletedAt IS ${status === "deleted" ? "NOT " : ""}NULL`;
  const params: unknown[] = [];
  if (status && ["pending_payment", "paid", "cancelled"].includes(status)) {
    sql += ` AND r.status = ?`;
    params.push(status);
  }
  if (status === "refunded") sql += ` AND r.refundedAt IS NOT NULL`;
  if (session) {
    sql += ` AND r.sessionId = ?`;
    params.push(session);
  }
  // The list staff work through when chasing outstanding media consent.
  if (waiverMissing) {
    sql += ` AND r.waiverAcceptedAt IS NULL AND r.status <> 'cancelled'`;
  }
  if (bracket && AGE_BRACKETS.some((b) => b.value === bracket)) {
    sql += ` AND r.ageBracket = ?`;
    params.push(bracket);
  }
  if (city) {
    // Matched loosely: the city is typed by the player, so "Mississauga" and
    // "mississauga, on" are the same place and both should come back.
    sql += ` AND r.city LIKE ?`;
    params.push(`%${city}%`);
  }
  // Exact, unlike the city: these come from a picker rather than from typing.
  if (region) {
    sql += ` AND r.region = ?`;
    params.push(region);
  }
  if (country) {
    sql += ` AND r.country = ?`;
    params.push(country);
  }
  if (skill) {
    sql += ` AND r.skillLevel = ?`;
    params.push(skill);
  }
  if (search) {
    sql += ` AND (r.firstName LIKE ? OR r.lastName LIKE ? OR r.email LIKE ? OR r.etransferRef LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  // Staff pick Toronto calendar days; createdAt is stored UTC.
  const fromUtc = from ? torontoDayBoundaryUtc(from, "start") : null;
  const toUtc = to ? torontoDayBoundaryUtc(to, "end") : null;
  if (fromUtc) {
    sql += ` AND r.createdAt >= ?`;
    params.push(fromUtc);
  }
  if (toUtc) {
    sql += ` AND r.createdAt <= ?`;
    params.push(toUtc);
  }
  sql += ` ORDER BY r.createdAt ${oldestFirst ? "ASC" : "DESC"}`;

  let regs: Record<string, unknown>[];
  try {
    regs = await q<Record<string, unknown>>(sql, params);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }

  const header = [
    "first_name", "last_name", "email", "phone", "dob", "age_bracket", "skill_level",
    "city", "region", "country", "postal_code",
    "location", "package", "amount", "method", "status", "ref", "created_at",
    "registered_toronto", "waiver_accepted_toronto",
    "deleted_at", "refund_given_on", "refund_amount", "refund_reference", "refund_recorded_by",
  ];
  const rows = regs.map((r) =>
    [
      r.first_name, r.last_name, r.email, r.phone, r.dob ?? "", r.age_bracket, r.skill_level,
      r.city ?? "", r.region ?? "", r.country ?? "", r.postal_code ?? "",
      r.location ?? "", r.package ?? "",
      (Number(r.amount_cents) / 100).toFixed(2), r.payment_method, r.status,
      r.etransfer_ref ?? "", r.created_at,
      r.created_at ? formatTimestampToronto(String(r.created_at)) : "",
      r.waiver_accepted_at ? formatTimestampToronto(String(r.waiver_accepted_at)) : "not on file",
      r.deleted_at ?? "", r.refund_given_on ?? "",
      r.refund_amount_cents == null ? "" : (Number(r.refund_amount_cents) / 100).toFixed(2),
      r.refund_reference ?? "", r.refund_recorded_by ?? "",
    ].map(csvCell).join(",")
  );
  const csv = [header.join(","), ...rows].join("\r\n");

  // This is the one route that hands a copy of the member list - names, phone
  // numbers, children's dates of birth - to a file that leaves the building.
  // Logged after the rows are counted, so the record says how much left.
  const actor = await requestActor();
  await recordSecurityEvent("export.registrations", {
    actorEmail: u.email,
    actorUserId: u.userId,
    ip: actor.ip,
    userAgent: actor.userAgent,
    // The filters, never the search term itself: that is a member's name or
    // email, and the log is not the place for a second copy of one.
    detail: [
      `${regs.length} rows`,
      status ? `status=${status}` : null,
      session ? `session=${session}` : null,
      from ? `from=${from}` : null,
      to ? `to=${to}` : null,
      waiverMissing ? "waiver=missing" : null,
      bracket ? `bracket=${bracket}` : null,
      // The city is an area, not a person, so it is safe in the log where the
      // search term is not.
      city ? `city=${city}` : null,
      region ? `region=${region}` : null,
      country ? `country=${country}` : null,
      skill ? `skill=${skill}` : null,
      search ? "filtered by search" : null,
    ]
      .filter(Boolean)
      .join(", "),
  });

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=registrations.csv",
    },
  });
}
