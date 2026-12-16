import { Fragment } from "react";
import { getRosterForDate } from "@/lib/queries/roster";
import { Icon } from "@/components/Icon";
import { todayToronto, formatDateLong } from "@/lib/dates";
import { priceKindLabel } from "@/lib/pricing";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function AdminTodayPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; loc?: string }>;
}) {
  const { date, loc } = await searchParams;
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayToronto();
  const all = await getRosterForDate(day);

  // Every court playing today, so the filter lists what is actually on rather
  // than the full location table.
  const locations = [...new Set(all.map((r) => r.locationName))].sort();
  const filterLocation = loc && locations.includes(loc) ? loc : null;
  const rosters = filterLocation ? all.filter((r) => r.locationName === filterLocation) : all;
  const players = rosters.reduce((sum, r) => sum + r.players.length, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 mb-8 no-print">
        <h1 className="font-display text-3xl uppercase">Rosters</h1>
        <form method="get" className="flex flex-wrap items-center gap-2">
          <label htmlFor="date" className="font-bold text-lg">Date:</label>
          <input id="date" type="date" name="date" defaultValue={day}
            className="min-h-12 border-2 border-ink px-3 text-lg" />
          <label htmlFor="loc" className="font-bold text-lg">Court:</label>
          <select id="loc" name="loc" defaultValue={filterLocation ?? ""}
            className="min-h-12 border-2 border-ink px-3 text-lg max-w-full">
            <option value="">All courts</option>
            {locations.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">Apply filter</button>
          {filterLocation && (
            <a href={`/admin?date=${day}`} className="min-h-12 content-center text-lg underline underline-offset-4">
              Show all
            </a>
          )}
        </form>
        <PrintButton />
      </div>

      <h2 className="text-xl font-bold mb-2">{formatDateLong(day)}</h2>
      {all.length > 0 && (
        <p className="text-lg mb-6">
          {rosters.length} of {all.length} {all.length === 1 ? "court" : "courts"} ·{" "}
          {players} {players === 1 ? "player" : "players"}
          {filterLocation && <> · filtered to <strong>{filterLocation}</strong></>}
        </p>
      )}

      {all.length === 0 && (
        <p className="text-xl">No locations are playing on this date.</p>
      )}

      <div className="space-y-10">
        {rosters.map((r) => (
          <section key={r.sessionId} className="overflow-hidden rounded-xl border-2 border-ink">
            <header className="bg-ink text-white px-4 py-3 flex flex-wrap justify-between gap-2">
              <h3 className="font-display text-xl uppercase">
                {r.locationName}
                {/* One venue hosts pickleball on Tuesday and basketball on
                    Thursday, so the sport belongs beside the name. */}
                <span className="block text-base font-nav normal-case">{r.programName}</span>
              </h3>
              <p className="text-lg">
                {r.timeLabel} · <strong>{r.players.length} / {r.capacity}</strong>
              </p>
            </header>
            <p className={`px-4 py-2 text-lg ${r.coachNames.length ? "" : "text-amber-700 font-bold"}`}>
              Coach: {r.coachNames.length ? r.coachNames.join(", ") : "No coach assigned"}
            </p>
            {r.players.length > 0 ? (
              <table className="w-full text-lg">
                <thead>
                  <tr className="text-left border-t-2 border-ink">
                    <th className="px-4 py-2">Player</th>
                    <th className="px-4 py-2">Booked</th>
                    <th className="px-4 py-2">Skill</th>
                    <th className="px-4 py-2">Age</th>
                    <th className="px-4 py-2">Paid</th>
                    <th className="px-4 py-2">Phone</th>
                    <th className="px-4 py-2">In an emergency</th>
                  </tr>
                </thead>
                <tbody>
                  {r.players.map((p, i) => (
                    <Fragment key={i}>
                    <tr className={`border-t border-ink/20 ${p.status !== "paid" ? "bg-amber-50" : ""}`}>
                      <td className="px-4 py-2 font-bold">
                        {p.name}
                        {p.subFor && (
                          <span className="block text-sm font-normal">sub for {p.subFor}</span>
                        )}
                      </td>
                      <td className="px-4 py-2">{priceKindLabel(p.purchase, p.dinkAndDash)}{p.paddle && <span className="block font-bold">{p.paddle}</span>}</td>
                      <td className="px-4 py-2">{p.skill}</td>
                      <td className="px-4 py-2">{p.ageBracket}</td>
                      <td className="px-4 py-2">
                    <span className="flex items-center gap-2">
                      <Icon
                        name={p.status === "paid" ? "check" : "alert"}
                        className={`h-5 w-5 ${p.status === "paid" ? "text-go" : "text-brand"}`}
                      />
                      {p.status === "paid" ? "Paid" : `Pending (${p.method})`}
                    </span>
                  </td>
                      <td className="px-4 py-2">{p.phone}</td>
                      <td className="px-4 py-2">
                        {p.emergencyContact ?? (
                          <span className="text-ink/50">Not on file</span>
                        )}
                      </td>
                    </tr>
                    {/* Health sits on its own line rather than in a seventh
                        column: it is only there for the handful of players who
                        declared something, and on the night it matters somebody
                        is reading it in a hurry. Absent means unanswered, so
                        nothing is printed - never "none". */}
                    {(p.allergies || p.medicalNotes) && (
                      <tr className={p.status !== "paid" ? "bg-amber-50" : ""}>
                        <td colSpan={7} className="px-4 pb-3 -mt-1">
                          <div className="border-l-4 border-brand pl-3 text-base space-y-1">
                            {p.allergies && (
                              <p>
                                <strong className="uppercase text-sm tracking-wide">
                                  Allergies:
                                </strong>{" "}
                                {p.allergies}
                              </p>
                            )}
                            {p.medicalNotes && (
                              <p>
                                <strong className="uppercase text-sm tracking-wide">
                                  Medical:
                                </strong>{" "}
                                {p.medicalNotes}
                              </p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-4 py-3 text-lg border-t-2 border-ink">No registrations yet.</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
