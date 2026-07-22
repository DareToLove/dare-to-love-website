import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/db/server";

function csvCell(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u || u.role !== "admin" || u.mustChangePassword)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  const status = searchParams.get("status");
  const session = searchParams.get("session");

  const db = getSupabaseAdmin();
  let query = db
    .from("registrations")
    .select("*, sessions(locations(name)), price_options(label)")
    .order("created_at", { ascending: false });
  if (status && ["pending_payment", "paid", "cancelled"].includes(status))
    query = query.eq("status", status);
  if (session) query = query.eq("session_id", session);
  if (q)
    query = query.or(
      `first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%,etransfer_ref.ilike.%${q}%`
    );
  const { data: regs, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const header = [
    "first_name", "last_name", "email", "phone", "age_bracket", "skill_level",
    "location", "package", "amount", "method", "status", "ref", "created_at",
  ];
  const rows = (regs ?? []).map((r) =>
    [
      r.first_name, r.last_name, r.email, r.phone, r.age_bracket, r.skill_level,
      (r.sessions as unknown as { locations: { name: string } })?.locations?.name ?? "",
      (r.price_options as unknown as { label: string })?.label ?? "",
      (r.amount_cents / 100).toFixed(2), r.payment_method, r.status,
      r.etransfer_ref ?? "", r.created_at,
    ].map(csvCell).join(",")
  );
  const csv = [header.join(","), ...rows].join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=registrations.csv",
    },
  });
}
