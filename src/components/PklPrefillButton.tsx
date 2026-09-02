import { pklStartUrl } from "@/lib/pkl-prefill";
import { PKLBALL_PLUS_URL } from "./SisterSiteNote";

/**
 * The button that starts the drop-in pre-fill handoff.
 *
 * A server component, so `PKL_DROPIN_START_URL` is read on the server and the
 * browser only ever sees the finished link. It renders nothing when the
 * integration is unconfigured or the variable does not point at the documented
 * `/api/dtl/start` endpoint - a button that leads nowhere is worse than no
 * button, and pinning the path stops a fat-fingered variable turning the club's
 * own page into a redirect to somewhere else.
 *
 * The session id rides along as the opaque `state`, so PKLball+ can hand us
 * back which drop-in the player came from. It is echoed untouched and must
 * match `[A-Za-z0-9_-]{1,64}`; a session id is numeric, so it always does.
 *
 * Contract: PKL-Court-Connect/docs/dtl-integration.md
 */
export function PklPrefillButton({
  sessionId,
  className = "",
  embedded = false,
}: {
  sessionId: string;
  className?: string;
  /** Render inside a shared notice panel instead of drawing another box. */
  embedded?: boolean;
}) {
  const href = pklStartUrl(process.env.PKL_DROPIN_START_URL, sessionId);
  if (!href) return null;

  return (
    <div
      className={`${
        embedded
          ? "px-4 py-4 text-base md:px-5"
          : "rounded-xl border-2 border-ink bg-court p-5 text-lg"
      } ${className}`}
    >
      <p>
        <strong>Already on PKLball+?</strong> Bring your details across and this form arrives
        mostly filled in. You will sign in on{" "}
        <span className="font-bold">{new URL(PKLBALL_PLUS_URL).host}</span> and come straight
        back here.
      </p>
      <a
        href={href}
        className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg border-2 border-ink bg-white px-4 text-base font-bold hover:bg-brand-tint"
      >
        Fill this in from PKLball+
      </a>
      <p className="mt-2 text-sm text-ink/70">
        {/* Said before they go, not after they come back. */}
        We never see your PKLball+ password, and you can change anything that comes across.
      </p>
    </div>
  );
}
