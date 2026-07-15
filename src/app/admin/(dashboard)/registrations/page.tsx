import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/db/server";
import { RowActions } from "@/components/RowActions";

export const dynamic = "force-dynamic";

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; session?: string }>;
}) {
  const { q, status, session } = await searchParams;
  const db = getSupabaseAdmin();

  const { data: sessions } = await db
    .from("sessions")
    .select("id, locations(name)")
    .order("weekday");

  let query = db
    .from("registrations")
    .select("*, sessions(locations(name)), price_options(label)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (status && ["pending_payment", "paid", "cancelled"].includes(status))
    query = query.eq("status", status);
  if (session) query = query.eq("session_id", session);
  if (q)
    query = query.or(
      `first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%,etransfer_ref.ilike.%${q}%`
    );
  const { data: regs } = await query;

  const exportParams = new URLSearchParams();
  if (q) exportParams.set("q", q);
  if (status) exportParams.set("status", status);
  if (session) exportParams.set("session", session);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="font-display text-3xl uppercase">Registrations</h1>
        <div className="flex gap-3">
          <Link href="/admin/registrations/new"
            className="min-h-12 inline-flex items-center px-5 border-2 border-ink bg-brand text-white font-bold text-lg">
            + Add person
          </Link>
          <a href={`/admin/registrations/export?${exportParams}`}
            className="min-h-12 inline-flex items-center px-5 border-2 border-ink font-bold text-lg hover:bg-court">
            Export CSV
          </a>
        </div>
      </div>

      <form method="get" className="flex flex-wrap gap-3 mb-6">
        <input name="q" defaultValue={q ?? ""} placeholder="Search name, email or ref code"
          className="min-h-12 border-2 border-ink px-3 text-lg flex-1 min-w-60" />
        <select name="status" defaultValue={status ?? ""}
          className="min-h-12 border-2 border-ink px-3 text-lg">
          <option value="">Any status</option>
          <option value="pending_payment">Pending payment</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select name="session" defaultValue={session ?? ""}
          className="min-h-12 border-2 border-ink px-3 text-lg">
          <option value="">All locations</option>
          {(sessions ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {(s.locations as unknown as { name: string }).name}
            </option>
          ))}
        </select>
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">Filter</button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-lg min-w-200">
          <thead>
            <tr className="text-left border-b-2 border-ink">
              <th className="px-2 py-2">Name</th>
              <th className="px-2 py-2">Location</th>
              <th className="px-2 py-2">Package</th>
              <th className="px-2 py-2">Amount</th>
              <th className="px-2 py-2">Status</th>
              <th className="px-2 py-2">Ref</th>
              <th className="px-2 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {(regs ?? []).map((r) => (
              <tr key={r.id} className="border-b border-ink/15 align-top">
                <td className="px-2 py-3">
                  <strong>{r.first_name} {r.last_name}</strong>
                  <span className="block text-base text-ink/70">{r.email} · {r.phone}</span>
                </td>
                <td className="px-2 py-3">
                  {(r.sessions as unknown as { locations: { name: string } })?.locations?.name}
                </td>
                <td className="px-2 py-3">
                  {(r.price_options as unknown as { label: string })?.label}
                </td>
                <td className="px-2 py-3">${(r.amount_cents / 100).toFixed(2)}</td>
                <td className="px-2 py-3">
                  {r.status === "paid" && <span className="text-go font-bold">Paid</span>}
                  {r.status === "pending_payment" && (
                    <span className="text-amber-700 font-bold">Pending ({r.payment_method})</span>
                  )}
                  {r.status === "cancelled" && <span className="text-ink/50">Cancelled</span>}
                </td>
                <td className="px-2 py-3">{r.etransfer_ref ?? "—"}</td>
                <td className="px-2 py-3">
                  <RowActions registrationId={r.id} status={r.status}
                    name={`${r.first_name} ${r.last_name}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {(regs ?? []).length === 0 && <p className="text-xl py-8">No registrations match.</p>}
      </div>
    </div>
  );
}
