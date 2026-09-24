import "server-only";
import { exec, one } from "@/lib/db/mysql";
import {
  bucketKey,
  decide,
  RATE_LIMITS,
  type RateLimitDecision,
  type RateLimitPolicy,
} from "@/lib/rate-limit";

/**
 * Counts one attempt against a policy and says whether it may proceed.
 *
 * Two statements rather than one: MySQL cannot return the value it just wrote
 * from an upsert, and the alternative - a transaction with SELECT ... FOR UPDATE
 * - would put a lock on the booking path for a counter. The increment itself is
 * atomic, which is the part that has to be; two callers racing the read-back can
 * at worst let one extra attempt through, and a limit of 15 that occasionally
 * behaves like 16 is not a limit anyone can exploit.
 *
 * Fails open. If the counter is unreachable the request is allowed, because the
 * alternative is a database blip closing registration and locking staff out of
 * their own dashboard. That is the right call for a club booking site and the
 * wrong one for a bank; it is a decision, not an oversight.
 */
export async function hitRateLimit(
  policy: RateLimitPolicy,
  identifier: string
): Promise<RateLimitDecision> {
  const bucket = bucketKey(policy, identifier);
  try {
    // The two assignments are order-dependent: MySQL evaluates ON DUPLICATE KEY
    // UPDATE left to right and later expressions see values already assigned, so
    // `hits` must be decided while windowStart still holds the *old* window.
    // Swapping these two lines silently makes every window reset to 1.
    await exec(
      `INSERT INTO dtl_rate_limits (bucket, windowStart, hits)
            VALUES (?, UTC_TIMESTAMP(), 1)
       ON DUPLICATE KEY UPDATE
            hits = IF(windowStart <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND), 1, hits + 1),
            windowStart = IF(windowStart <= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND),
                             UTC_TIMESTAMP(), windowStart)`,
      [bucket, policy.windowSeconds, policy.windowSeconds]
    );

    const row = await one<{ hits: number; retry_after: number }>(
      `SELECT hits,
              GREATEST(0, ? - TIMESTAMPDIFF(SECOND, windowStart, UTC_TIMESTAMP())) AS retry_after
         FROM dtl_rate_limits WHERE bucket = ?`,
      [policy.windowSeconds, bucket]
    );
    if (!row) return { allowed: true, retryAfterSeconds: 0 };

    return decide(policy, Number(row.hits), Number(row.retry_after));
  } catch (error) {
    console.error("rate limit check failed", policy.name, String(error));
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/** Count the caller and the destination independently before writing or emailing. */
export async function hitPublicFormRateLimit(
  ip: string,
  email: string,
  policy: RateLimitPolicy = RATE_LIMITS.publicForm,
): Promise<RateLimitDecision> {
  const caller = await hitRateLimit(policy, ip);
  if (!caller.allowed) return caller;
  return hitRateLimit(RATE_LIMITS.publicFormRecipient, email);
}

/**
 * Drops counters whose window closed a day ago. Called from the daily cron
 * beside the other sweeps: the table gains a row per distinct caller per limit
 * and would otherwise grow forever on rows that stopped meaning anything.
 */
export async function purgeStaleRateLimits(): Promise<number> {
  const res = await exec(
    `DELETE FROM dtl_rate_limits WHERE windowStart < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)`
  );
  return res.affectedRows ?? 0;
}
