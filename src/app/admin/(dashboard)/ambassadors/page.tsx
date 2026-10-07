import type { Metadata } from "next";
import Link from "next/link";
import { q } from "@/lib/db/mysql";
import { getAllAmbassadors } from "@/lib/queries/ambassadors";
import { getAllowlist, getAllSessionAccess } from "@/lib/queries/session-access";
import { formatTime } from "@/lib/queries/locations";
import { publicSiteOrigin } from "@/lib/site-url";
import { Button } from "@/components/Button";
import { CopyButton } from "@/components/CopyButton";
import { CreateAmbassadorAccount } from "@/components/admin/CreateAmbassadorAccount";
import {
  allowEmail,
  assignAmbassador,
  disallowEmail,
  editAmbassador,
  makePrivate,
  makePublic,
  renameGroup,
  replaceGateLink,
  setGateOptions,
  unassignAmbassador,
} from "./actions";

export const metadata: Metadata = { title: "Ambassadors | Admin" };
export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const inputCls = "min-h-12 border-2 border-ink px-4 text-lg";
const labelCls = "block font-bold text-lg mb-1";
const thCls = "border border-ink bg-ink text-white p-2 text-lg text-left";
const tdCls = "border border-ink p-2 text-lg align-top";

interface SessionRow {
  id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  status: string;
  location_name: string;
  program_name: string;
}

/**
 * Who runs which court, and which courts are private.
 *
 * One route, two views. Without `?session=` it is a list of every court, which
 * is what staff open it for: seeing at a glance which locations are off public
 * sale and who is running them. With `?session=` it is that one court and every
 * control for it.
 *
 * The list came first: a page of forms - a group name, a run-by list and an
 * assign form for each of forty-odd courts - buries the two or three private
 * ones staff actually came to look at.
 */
export default async function AdminAmbassadorsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; error?: string }>;
}) {
  const { session: selectedId, error } = await searchParams;

  const sessions = await q<SessionRow>(
    `SELECT CAST(s.id AS CHAR) AS id, s.weekday, s.startTime AS start_time,
            s.endTime AS end_time, s.status,
            l.name AS location_name, p.name AS program_name
       FROM dtl_sessions s
       JOIN dtl_locations l ON l.id = s.locationId
       JOIN dtl_programs p ON p.id = s.programId
      WHERE s.active = 1
      ORDER BY p.name, s.weekday, l.name`
  );

  const gates = await getAllSessionAccess();
  const gateBySession = new Map(gates.map((g) => [g.session_id, g]));
  const assignments = await getAllAmbassadors();

  // A stale bookmark - or a court since deactivated - falls back to the list
  // rather than to a 404 an administrator has no way out of.
  const selected = selectedId ? (sessions.find((s) => s.id === selectedId) ?? null) : null;

  const alert = error ? (
    <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
      {error}
    </p>
  ) : null;

  if (!selected) {
    // Private courts first, then the order the query gave: sort is stable, so
    // programme, weekday and location are all still in place inside each half.
    const ordered = [...sessions].sort(
      (a, b) => Number(gateBySession.has(b.id)) - Number(gateBySession.has(a.id))
    );

    return (
      <div>
        <h1 className="font-display text-3xl uppercase">Ambassadors and private courts</h1>
        <p className="mt-3 max-w-3xl text-lg">
          An ambassador arranges a court for a group. Making a court private takes it off public
          sale and produces a sign-up link only that group has - which is what lets a location
          marked <strong>full</strong> still take its own members&rsquo; registrations.
        </p>
        <p className="mt-3 mb-6 max-w-3xl text-lg">
          Naming somebody here does not create their sign-in. Open the court and press{" "}
          <strong>Create sign-in</strong> beside their name: you get a temporary password to pass
          on, and they set their own at <code>/ambassador/login</code>.
        </p>

        {alert}

        <div className="overflow-x-auto">
          <table className="w-full border-2 border-ink">
            <thead>
              <tr>
                {["Court", "When", "Access", "Run by"].map((h) => (
                  <th key={h} className={thCls}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordered.map((session) => {
                const gate = gateBySession.get(session.id);
                const runBy = assignments.filter((a) => a.session_id === session.id);

                return (
                  <tr key={session.id}>
                    <td className={tdCls}>
                      <Link
                        href={`/admin/ambassadors?session=${session.id}`}
                        className="inline-flex min-h-12 items-center font-bold underline decoration-2 underline-offset-4"
                      >
                        {session.location_name}
                      </Link>
                      <span className="block text-ink/70">{session.program_name}</span>
                    </td>
                    <td className={tdCls}>
                      {DAY_LABELS[session.weekday]} {formatTime(session.start_time)}
                      &ndash;{formatTime(session.end_time)}
                    </td>
                    <td className={tdCls}>
                      {gate ? <strong>Private</strong> : "Public"}
                      {gate?.label && <span className="block">{gate.label}</span>}
                      {session.status === "full" && (
                        <span className="block text-ink/70">marked full</span>
                      )}
                    </td>
                    <td className={tdCls}>
                      {runBy.length === 0 ? (
                        <span className="text-ink/70">Nobody</span>
                      ) : (
                        runBy.map((a) => (
                          <span key={a.id} className="block">
                            {a.name || a.email}
                            {a.title && <span className="text-ink/70"> - {a.title}</span>}
                          </span>
                        ))
                      )}
                    </td>
                  </tr>
                );
              })}
              {sessions.length === 0 && (
                <tr>
                  <td className={tdCls} colSpan={4}>
                    No active courts.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const gate = gateBySession.get(selected.id) ?? null;
  // Only fetched when it is on: an allow list nobody is enforcing is not
  // something to show, and it is a query for every court that has none.
  const allowlist = gate?.require_allowlist ? await getAllowlist(selected.id) : [];
  const runBy = assignments.filter((a) => a.session_id === selected.id);
  const shareLink = gate
    ? `${publicSiteOrigin()}/register/${selected.id}?k=${gate.token}`
    : null;

  return (
    <div className="max-w-3xl">
      <Link
        href="/admin/ambassadors"
        className="text-lg underline decoration-2 underline-offset-4"
      >
        &larr; All courts
      </Link>

      <h1 className="mt-4 font-display text-3xl uppercase">{selected.location_name}</h1>
      <p className="mt-1 mb-6 text-lg">
        {selected.program_name} &middot; {DAY_LABELS[selected.weekday]}{" "}
        {formatTime(selected.start_time)}&ndash;{formatTime(selected.end_time)}
        {selected.status === "full" && " · marked full"}
      </p>

      {alert}

      {gate ? (
        <section className="rounded-xl border-2 border-ink bg-court p-5">
          <h2 className="font-display text-2xl uppercase">Private court</h2>

          <form action={renameGroup} className="mt-4 flex flex-wrap items-end gap-3">
            <input type="hidden" name="sessionId" value={selected.id} />
            <div>
              <label htmlFor="label" className={labelCls}>
                Group name
              </label>
              <input
                id="label"
                name="label"
                defaultValue={gate.label}
                maxLength={200}
                placeholder="e.g. Tuesday regulars"
                className={inputCls}
              />
            </div>
            <Button type="submit" variant="outline">
              Save name
            </Button>
          </form>

          <p className={`${labelCls} mt-6`}>Sign-up link</p>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-start">
            <p className="min-w-0 flex-1 select-all break-all rounded-xl border-2 border-ink bg-white p-4 text-lg">
              {shareLink}
            </p>
            {shareLink && <CopyButton value={shareLink} label="Copy link" className="shrink-0" />}
          </div>
          <form action={replaceGateLink} className="mt-3">
            <input type="hidden" name="sessionId" value={selected.id} />
            <Button type="submit" variant="outline">
              Replace link
            </Button>
            <span className="ml-3 text-lg">
              The old link stops working straight away, so the whole group needs the new one.
            </span>
          </form>

          <form action={setGateOptions} className="mt-6 space-y-3">
            <input type="hidden" name="sessionId" value={selected.id} />
            <label className="flex items-start gap-3 text-lg">
              <input
                type="checkbox"
                name="requireSignIn"
                defaultChecked={gate.require_sign_in}
                className="mt-1 h-6 w-6"
              />
              <span>Players must sign in to a club account before signing up.</span>
            </label>
            <label className="flex items-start gap-3 text-lg">
              <input
                type="checkbox"
                name="requireAllowlist"
                defaultChecked={gate.require_allowlist}
                className="mt-1 h-6 w-6"
              />
              <span>Only the addresses on the allow list below can sign up.</span>
            </label>
            <label className="flex items-start gap-3 text-lg">
              <input
                type="checkbox"
                name="allowDropins"
                defaultChecked={gate.allow_dropins}
                className="mt-1 h-6 w-6"
              />
              <span>
                Offer drop-ins to the public. Off, this court shows as full on the finder with
                no drop-in button.
              </span>
            </label>
            <Button type="submit" variant="outline">
              Save checks
            </Button>
          </form>

          <form action={makePublic} className="mt-6">
            <input type="hidden" name="sessionId" value={selected.id} />
            <Button type="submit" variant="outline">
              Make public again
            </Button>
          </form>
        </section>
      ) : (
        <section className="rounded-xl border-2 border-ink p-5">
          <h2 className="font-display text-2xl uppercase">Public court</h2>
          <p className="mt-2 text-lg">
            Anyone can sign up for this one. Making it private takes it off public sale and
            produces a link only the group has.
          </p>
          <form action={makePrivate} className="mt-4 flex flex-wrap items-end gap-3">
            <input type="hidden" name="sessionId" value={selected.id} />
            <div>
              <label htmlFor="label" className={labelCls}>
                Group name
              </label>
              <input
                id="label"
                name="label"
                placeholder="e.g. Tuesday regulars"
                className={inputCls}
              />
            </div>
            <Button type="submit" variant="outline">
              Make this court private
            </Button>
          </form>
        </section>
      )}

      {gate?.require_allowlist && (
        <section className="mt-8">
          <h2 className="font-display text-2xl uppercase">Allow list</h2>
          {allowlist.length === 0 ? (
            // A live warning, not a note: this combination locks the whole
            // group out, and the person who can fix it is reading this.
            <p className="mt-3 rounded-xl border-2 border-brand bg-brand-tint p-4 text-lg">
              <strong>Nobody is on the list yet.</strong> While that check is on and the list is
              empty, nobody can sign up - not even with the link.
            </p>
          ) : (
            <ul className="rounded-xl mt-3 divide-y-2 divide-ink border-2 border-ink px-4">
              {allowlist.map((email) => (
                <li key={email} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="break-all text-lg">{email}</span>
                  <form action={disallowEmail}>
                    <input type="hidden" name="sessionId" value={selected.id} />
                    <input type="hidden" name="email" value={email} />
                    <Button type="submit" variant="outline">
                      Remove
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}

          <form action={allowEmail} className="mt-4 flex flex-wrap items-end gap-3">
            <input type="hidden" name="sessionId" value={selected.id} />
            <div>
              <label htmlFor="allow-email" className={labelCls}>
                Add an address
              </label>
              <input
                id="allow-email"
                name="email"
                type="email"
                required
                className={inputCls}
              />
            </div>
            <Button type="submit" variant="outline">
              Add
            </Button>
          </form>
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-display text-2xl uppercase">Run by</h2>
        <p className="mt-2 max-w-2xl text-lg">
          The title is what this person is on this court - court captain, group organiser,
          school contact. It is optional, and it belongs to the assignment rather than to
          the person, so somebody can be the captain of one court and a helper on another.
        </p>
        {runBy.length === 0 ? (
          <p className="mt-3 text-lg text-ink/70">Nobody assigned.</p>
        ) : (
          <ul className="rounded-xl mt-3 divide-y-2 divide-ink border-2 border-ink px-4">
            {runBy.map((a) => (
              <li key={a.id} className="py-4">
                {/* Two forms side by side, not one nested in the other: a Save
                    that could also delete the row is the wrong shape for a
                    control staff use to fix a typo. */}
                <div className="flex flex-wrap items-end gap-3">
                  <form action={editAmbassador} className="flex flex-wrap items-end gap-3">
                    <input type="hidden" name="sessionId" value={selected.id} />
                    <input type="hidden" name="oldEmail" value={a.email} />
                    <div>
                      <label htmlFor={`name-${a.id}`} className={labelCls}>
                        Name
                      </label>
                      <input
                        id={`name-${a.id}`}
                        name="name"
                        defaultValue={a.name}
                        maxLength={200}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor={`title-${a.id}`} className={labelCls}>
                        Title
                      </label>
                      <input
                        id={`title-${a.id}`}
                        name="title"
                        defaultValue={a.title}
                        maxLength={120}
                        placeholder="e.g. Court captain"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label htmlFor={`email-${a.id}`} className={labelCls}>
                        Email
                      </label>
                      <input
                        id={`email-${a.id}`}
                        name="email"
                        type="email"
                        defaultValue={a.email}
                        required
                        className={inputCls}
                      />
                    </div>
                    <Button type="submit" variant="outline">
                      Save
                    </Button>
                  </form>
                  <form action={unassignAmbassador}>
                    <input type="hidden" name="sessionId" value={selected.id} />
                    <input type="hidden" name="email" value={a.email} />
                    <Button type="submit" variant="outline">
                      Remove
                    </Button>
                  </form>
                </div>
                {/* Until they have signed in once, the assignment is waiting on
                    an address and nothing is wrong. Saying so stops staff
                    re-adding somebody who is already there. */}
                <CreateAmbassadorAccount sessionId={selected.id} email={a.email} hasAccount={Boolean(a.user_id)} />
              </li>
            ))}
          </ul>
        )}

        <form action={assignAmbassador} className="mt-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="sessionId" value={selected.id} />
          <div>
            <label htmlFor="new-name" className={labelCls}>
              Name
            </label>
            <input id="new-name" name="name" className={inputCls} />
          </div>
          <div>
            <label htmlFor="new-title" className={labelCls}>
              Title
            </label>
            <input
              id="new-title"
              name="title"
              maxLength={120}
              placeholder="e.g. Court captain"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="new-email" className={labelCls}>
              Email
            </label>
            <input id="new-email" name="email" type="email" required className={inputCls} />
          </div>
          <Button type="submit" variant="outline">
            Assign
          </Button>
        </form>
      </section>
    </div>
  );
}
