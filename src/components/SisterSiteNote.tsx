/**
 * PKLball+ is the club's sister booking site and shares this database, so a
 * player can book the same courts from either place. Shown wherever someone is
 * mid-booking or has just finished one.
 */
export const PKLBALL_PLUS_URL = "https://pklballplus.com";

export function SisterSiteNote({
  className = "",
  /** New tab by default so a half-filled registration form is never lost. */
  newTab = true,
  embedded = false,
}: {
  className?: string;
  newTab?: boolean;
  /** Render inside a shared notice panel instead of drawing another box. */
  embedded?: boolean;
}) {
  return (
    <div
      className={`${
        embedded
          ? "px-4 py-3 text-base md:px-5"
          : "rounded-xl border-2 border-ink bg-court p-5 text-lg"
      } ${className}`}
    >
      <p>
        <strong>Also on PKLball+.</strong> You can book these same courts on our sister site,{" "}
        <a
          href={PKLBALL_PLUS_URL}
          {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className="font-bold text-brand underline decoration-2 underline-offset-4"
        >
          pklballplus.com
        </a>
        {newTab ? " (opens in a new tab)" : ""}.
      </p>
    </div>
  );
}
