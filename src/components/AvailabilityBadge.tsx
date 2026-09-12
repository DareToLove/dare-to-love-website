export type AvailabilityTier = "open" | "low" | "full";

/** Single source of truth for the spots-left tiering used on the finder cards and the register-page summary. */
export function getAvailabilityTier(spots: number): AvailabilityTier {
  if (spots === 0) return "full";
  if (spots <= 5) return "low";
  return "open";
}

function spotWord(spots: number) {
  return spots === 1 ? "spot" : "spots";
}

/**
 * Renders the tiered availability status as text + color (never color alone):
 * open (>5) = green, low (1-5) = amber #8a5a00, full (0) = brand red.
 * `openLabel` lets callers keep their own wording for the "open" tier
 * while sharing the thresholds and colors with every other consumer.
 */
export function AvailabilityBadge({
  spots,
  openLabel,
  fullLabel = "Full, drop-ins may open",
  className = "",
}: {
  spots: number;
  openLabel?: string;
  /** For a court that will not sell drop-ins, so the badge does not promise them. */
  fullLabel?: string;
  className?: string;
}) {
  const tier = getAvailabilityTier(spots);

  if (tier === "full") {
    return (
      <p className={`font-display uppercase text-brand text-lg ${className}`}>
        {fullLabel}
      </p>
    );
  }

  if (tier === "low") {
    return (
      <p className={`font-bold text-lg text-[#8a5a00] ${className}`}>
        Only {spots} {spotWord(spots)} left
      </p>
    );
  }

  return (
    <p className={`font-bold text-lg text-go ${className}`}>
      {openLabel ?? `${spots} ${spotWord(spots)} left`}
    </p>
  );
}
