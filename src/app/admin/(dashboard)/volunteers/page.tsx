import { q } from "@/lib/db/mysql";
import { setVolunteerStatus, saveVolunteerNotes } from "./actions";
import { VOLUNTEER_STATUSES, isVolunteerStatus } from "@/lib/volunteer-application";
import type { VolunteerApplication } from "@/lib/db/types";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  new: "text-brand",
  contacted: "text-amber-700",
  approved: "text-go",
  declined: "text-ink/50",
};

export default async function VolunteersAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const filter = status && isVolunteerStatus(status) ? status : null;

  const all = await q<VolunteerApplication>(
    `SELECT CAST(id AS CHAR) AS id, name, email, phone, roles, availability, experience,
            status, notes, createdAt AS created_at
       FROM dtl_volunteer_applications
      ORDER BY FIELD(status,'new','contacted','approved','declined'), createdAt DESC`
  );
  const volunteers = filter ? all.filter((v) => v.status === filter) : all;
  const counts = new Map(
    VOLUNTEER_STATUSES.map((s) => [s.value, all.filter((v) => v.status === s.value).length])
  );

  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Volunteers</h1>
      <p className="text-lg mb-6">
        People who signed up at <strong>/volunteer</strong>. Everyone here still needs Safe
        Sport Training and a Vulnerable Sector Check before working with players.
      </p>

      <form method="get" className="flex flex-wrap items-end gap-3 mb-6">
        <div>
          <label className="block font-bold text-lg mb-1" htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={filter ?? ""}
            className="min-h-12 border-2 border-ink px-3 text-lg">
            <option value="">All ({all.length})</option>
            {VOLUNTEER_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label} ({counts.get(s.value) ?? 0})
              </option>
            ))}
          </select>
        </div>
        <button className="min-h-12 px-5 border-2 border-ink font-bold text-lg hover:bg-court">
          Show
        </button>
      </form>

      <ul className="space-y-4">
        {volunteers.map((v) => (
          <li key={v.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4 hover:bg-court/40">
            <div className="flex flex-wrap justify-between gap-2">
              <strong className="text-lg">{v.name}</strong>
              <span className={`font-bold ${STATUS_STYLE[v.status] ?? ""}`}>
                {VOLUNTEER_STATUSES.find((s) => s.value === v.status)?.label ?? v.status}
              </span>
            </div>
            <p className="text-base mt-1">
              {v.email} · {v.phone}
            </p>
            <p className="text-base mt-2"><strong>Wants to help with:</strong> {v.roles}</p>
            {v.availability && <p className="text-base mt-1"><strong>Available:</strong> {v.availability}</p>}
            {v.experience && <p className="text-base mt-2">{v.experience}</p>}
            <p className="text-base mt-1 text-ink/70">Signed up {v.created_at.slice(0, 16)}</p>
            {/* The notes box only opens with the row's buttons, so what is
                already saved is shown here where it can be read at a glance. */}
            {v.notes && <p className="text-base mt-2"><strong>Notes:</strong> {v.notes}</p>}

            <div className="reveal-actions mt-3 flex flex-wrap gap-2">
              {VOLUNTEER_STATUSES.filter((s) => s.value !== v.status).map((s) => (
                <form key={s.value} action={setVolunteerStatus}>
                  <input type="hidden" name="volunteerId" value={v.id} />
                  <input type="hidden" name="status" value={s.value} />
                  <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
                    Mark {s.label.toLowerCase()}
                  </button>
                </form>
              ))}
            </div>

            <form action={saveVolunteerNotes} className="reveal-actions mt-3 flex flex-wrap items-end gap-2">
              <input type="hidden" name="volunteerId" value={v.id} />
              <div className="flex-1 min-w-64">
                <label className="block font-bold" htmlFor={`notes-${v.id}`}>Notes</label>
                <input id={`notes-${v.id}`} name="notes" defaultValue={v.notes ?? ""}
                  placeholder="Called Jan 8, sending VSC form"
                  className="w-full min-h-12 border-2 border-ink px-3 text-lg" />
              </div>
              <button className="min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court">
                Save
              </button>
            </form>
          </li>
        ))}
        {volunteers.length === 0 && (
          <li className="text-lg">
            {all.length === 0
              ? "No volunteer sign-ups yet."
              : "Nobody with that status. Choose All to see everyone."}
          </li>
        )}
      </ul>
    </div>
  );
}
