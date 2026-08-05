import Link from "next/link";
import { listMembers } from "@/lib/queries/members";
import { formatMoney } from "@/lib/money";
import { formatTimestampToronto, todayToronto } from "@/lib/dates";
import { ageOn } from "@/lib/dob";

export const dynamic = "force-dynamic";

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q: search } = await searchParams;
  const members = await listMembers(search?.trim() || null);
  const today = todayToronto();

  return (
    <div>
      <h1 className="font-display text-3xl uppercase mb-2">Members</h1>
      <p className="text-lg mb-6">
        Everyone who has bought a package, one row per person. Open someone to see what they have
        booked and to leave a note for the rest of the staff.
      </p>

      <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="block font-bold text-lg mb-1" htmlFor="q">Search</label>
          <input id="q" name="q" defaultValue={search ?? ""} placeholder="Name, email or phone"
            className="min-h-12 w-72 max-w-full border-2 border-ink px-3 text-lg" />
        </div>
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
          Search
        </button>
        {search && (
          <Link href="/admin/members"
            className="min-h-12 content-center text-lg underline underline-offset-4">
            Clear
          </Link>
        )}
      </form>

      <div className="overflow-x-auto">
        <table className="w-full min-w-3xl border-2 border-ink">
          <thead>
            <tr>
              {["Member", "Age", "Booked", "Paid", "Owing", "Last booking", "Notes"].map((h) => (
                <th key={h} className="border border-ink bg-ink text-white p-2 text-lg text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const age = m.dob ? ageOn(m.dob, today) : null;
              return (
                <tr key={m.email}>
                  <td className="border border-ink p-2 text-lg">
                    <Link href={`/admin/members/${encodeURIComponent(m.email)}`}
                      className="font-bold underline underline-offset-4">
                      {m.name}
                    </Link>
                    <span className="block text-base text-ink/70">{m.email}</span>
                    <span className="block text-base text-ink/70">{m.locations}</span>
                  </td>
                  <td className="border border-ink p-2 text-lg">
                    {age !== null ? age : <span className="text-ink/50">{m.age_bracket}</span>}
                  </td>
                  <td className="border border-ink p-2 text-lg">
                    {m.registrations}
                    {m.cancelled > 0 && (
                      <span className="block text-base text-ink/60">{m.cancelled} cancelled</span>
                    )}
                  </td>
                  <td className="border border-ink p-2 text-lg">{formatMoney(m.paid_cents)}</td>
                  <td className={`border border-ink p-2 text-lg ${m.owing_cents > 0 ? "text-brand font-bold" : ""}`}>
                    {formatMoney(m.owing_cents)}
                  </td>
                  <td className="border border-ink p-2 text-base">
                    {formatTimestampToronto(m.last_registered)}
                  </td>
                  <td className="border border-ink p-2 text-lg">
                    {m.notes > 0 ? m.notes : " - "}
                    {m.issues > 0 && (
                      <strong className="block text-base text-brand">{m.issues} issue{m.issues === 1 ? "" : "s"}</strong>
                    )}
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td colSpan={7} className="border border-ink p-4 text-lg">
                  {search ? "Nobody matches that search." : "No registrations yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
