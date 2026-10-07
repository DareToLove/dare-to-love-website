import { listCodeRequests } from "@/lib/queries/code-requests";
import { describeCodeRequest, CODE_REQUEST_DAYS } from "@/lib/code-requests";
import { approveRequest, declineRequest } from "./actions";

export const dynamic = "force-dynamic";

/**
 * Codes ambassadors have asked for. Approving mints one code bound to the
 * player's email, good for {CODE_REQUEST_DAYS} days, and emails it to them;
 * the code then shows on Codes or Promos like any other, where its expiry can
 * be changed.
 */
export default async function CodeRequestsPage() {
  const requests = await listCodeRequests();
  const buttonCls = "min-h-12 px-4 border-2 border-ink font-bold text-lg hover:bg-court";
  return (
    <div className="max-w-4xl">
      <h1 className="font-display text-3xl uppercase mb-2">Code requests</h1>
      <p className="text-lg mb-6">
        Ambassadors ask here for free nights or dollars off for their players. Nothing reaches the
        player until you approve: then the code is made, tied to their email, good for{" "}
        {CODE_REQUEST_DAYS} days, and emailed to them.
      </p>
      {requests.length === 0 ? (
        <p className="text-lg">No requests yet.</p>
      ) : (
        <ul className="space-y-4">
          {requests.map((r) => (
            <li key={r.id} className={`rounded-xl border-2 border-ink p-4 ${r.status === "pending" ? "" : "opacity-70"}`}>
              <p className="text-lg font-bold">
                {describeCodeRequest(r.kind, r.quantity)} for {r.player_name} · {r.location_name}
              </p>
              <p className="text-lg">
                {r.player_email} · asked by {r.requested_by} on {r.created_at.slice(0, 10)}
              </p>
              <p className="text-lg">Why: {r.reason}</p>
              {r.status === "pending" ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <form action={approveRequest}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className={buttonCls}>Approve and email the code</button>
                  </form>
                  <form action={declineRequest}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className={buttonCls}>Decline</button>
                  </form>
                </div>
              ) : (
                <p className="mt-2 text-lg font-bold">
                  {r.status === "approved" ? `Approved - ${r.code ?? ""}` : "Declined"}
                  {r.decided_by ? ` by ${r.decided_by}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
