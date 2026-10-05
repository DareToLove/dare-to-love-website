import Link from "next/link";
import { listMembers } from "@/lib/queries/members";
import { listPklSignups } from "@/lib/queries/pkl-signups";
import { MemberRow } from "@/components/admin/MemberRow";
import { activeSanctionKeys } from "@/lib/queries/sanctions";
import { memberKey } from "@/lib/member-key";
import { todayToronto } from "@/lib/dates";
import { ageOn } from "@/lib/dob";

export const dynamic = "force-dynamic";

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q: search } = await searchParams;
  // One query for every member with something in force, rather than one per
  // row: the list is the whole club, and a badge is not worth N round trips.
  const [members, sanctions, pkl] = await Promise.all([
    listMembers(search?.trim() || null),
    activeSanctionKeys(),
    // Never fatal: the table belongs to PKLball+, and the member list must
    // still load if its shape ever changes under us.
    listPklSignups().catch((e) => {
      console.error("PKLball+ sign-ups unavailable", e);
      return null;
    }),
  ]);
  const pklSignedUp = pkl?.filter((p) => p.signed_up) ?? [];
  const today = todayToronto();

  return (
    <div>
      <h1 className="font-display text-3xl uppercase mb-2">Members</h1>
      <p className="text-lg mb-6">
        Everyone who has bought a package, one row per person. A household books on one email -
        each name on it is its own member. Tap a row to drop down what they have booked and what
        staff have written about them.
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
        <table className="w-full min-w-3xl tabular-nums border-2 border-ink">
          <thead>
            <tr>
              {[
                "Member",
                "Age",
                "Booked",
                // Both money columns sum packages, which are quoted pre-tax
                // everywhere else too - saying so keeps them from being read
                // as what the bank saw.
                "Paid (before HST)",
                "Owing (before HST)",
                "Last booking",
                "Notes",
              ].map((h) => (
                <th key={h} className="border border-ink bg-ink text-white p-2 text-lg text-left">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <MemberRow
                key={memberKey(m.email, m.name_key)}
                member={m}
                age={m.dob ? ageOn(m.dob, today) : null}
                sanction={
                  sanctions.get(`${m.email}|${m.name_key}`) ?? sanctions.get(`${m.email}|`) ?? null
                }
              />
            ))}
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

      <section className="mt-10">
        <h2 className="font-display text-2xl uppercase mb-2">On PKLball+</h2>
        {pkl === null ? (
          <p className="text-lg">PKLball+ could not be read just now.</p>
        ) : pklSignedUp.length === 0 ? (
          <p className="text-lg">
            Nobody yet. Players who sign up on pklballplus.com with the email they registered here
            appear once PKLball+ matches them to their registration.
          </p>
        ) : (
          <>
            <p className="text-lg mb-4">
              {pklSignedUp.length} club member{pklSignedUp.length === 1 ? " has" : "s have"} signed up on
              pklballplus.com with the email they registered here.
            </p>
            <table className="w-full tabular-nums border-2 border-ink">
              <thead>
                <tr>
                  {["Member", "Email", "Membership from", "Free until"].map((h) => (
                    <th key={h} className="border border-ink bg-ink text-white p-2 text-lg text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pklSignedUp.map((p) => (
                  <tr key={p.email}>
                    <td className="border border-ink p-2 text-lg">{p.name ?? "-"}</td>
                    <td className="border border-ink p-2 text-lg">{p.email}</td>
                    <td className="border border-ink p-2 text-lg">{p.granted_at}</td>
                    <td className="border border-ink p-2 text-lg">{p.expires_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>
    </div>
  );
}
