import { recentSecurityEvents, SECURITY_EVENT_RETENTION_DAYS } from "@/lib/queries/security-events";
import {
  describeEvent,
  summarizeSecurityLog,
  summaryHeadline,
  type EventTone,
} from "@/lib/security-log";
import { formatTimestampToronto } from "@/lib/dates";

export const dynamic = "force-dynamic";

const ROWS = 200;

/** Loud enough to find while scanning, quiet enough not to cry wolf. */
const TONE: Record<EventTone, string> = {
  alert: "border-brand text-brand font-bold",
  watch: "border-ink text-ink",
  routine: "border-muted text-muted",
};

export default async function SecurityPage() {
  const rows = await recentSecurityEvents(ROWS);
  const summary = summarizeSecurityLog(rows, new Date().toISOString());

  return (
    <div className="max-w-5xl">
      <h1 className="font-display text-3xl uppercase mb-2">Security log</h1>
      <p className="text-lg mb-8 text-muted">
        Sign-ins, blocked attempts, password changes, and every download of the
        registration list. Kept for {SECURITY_EVENT_RETENTION_DAYS} days.
      </p>

      <p className="text-2xl font-bold border-2 border-ink rounded-xl p-4 mb-6">
        {summaryHeadline(summary)}
      </p>

      {summary.repeatOffenders.length > 0 && (
        <section className="border-2 border-brand rounded-xl p-4 mb-8">
          <h2 className="font-bold text-xl mb-2">Addresses trying repeatedly</h2>
          <ul className="text-lg">
            {summary.repeatOffenders.map((o) => (
              <li key={o.ip}>
                <code>{o.ip}</code> - {o.n} failed or blocked
              </li>
            ))}
          </ul>
          <p className="text-base mt-2 text-muted">
            Usually a member mistyping a password, or a whole family on one
            venue wi-fi. Worth asking about only if it keeps up for days.
          </p>
        </section>
      )}

      <h2 className="font-bold text-2xl mb-4">Last {ROWS} events</h2>
      {rows.length === 0 ? (
        <p className="text-lg">Nothing logged yet.</p>
      ) : (
        <div className="overflow-x-auto border-2 border-ink rounded-xl">
          <table className="w-full text-lg">
            <thead className="bg-court text-left">
              <tr>
                <th className="p-3 font-bold">When</th>
                <th className="p-3 font-bold">What happened</th>
                <th className="p-3 font-bold">Who</th>
                <th className="p-3 font-bold">From</th>
                <th className="p-3 font-bold">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const { label, tone } = describeEvent(r.event);
                return (
                  <tr key={r.id} className="border-t-2 border-ink/15 align-top">
                    <td className="p-3 whitespace-nowrap">
                      {formatTimestampToronto(r.at)}
                    </td>
                    <td className="p-3">
                      <span className={`border-2 rounded-xl px-2 py-1 ${TONE[tone]}`}>
                        {label}
                      </span>
                    </td>
                    <td className="p-3 break-all">{r.actor_email ?? "-"}</td>
                    <td className="p-3 whitespace-nowrap">
                      <code>{r.ip ?? "-"}</code>
                    </td>
                    <td className="p-3 text-base">{r.detail ?? ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
