export interface EndpointRateLimitPolicy {
  readonly limit: number;
  readonly windowMs: number;
}

export interface EndpointRateLimitDecision {
  readonly allowed: boolean;
  readonly limit: number;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
  readonly resetAfterSeconds: number;
}

type Counter = {
  count: number;
  resetAt: number;
};

/**
 * A cheap, process-local ceiling for every HTTP endpoint and Server Action.
 *
 * High-value public flows also use the durable MySQL limiter in
 * `queries/rate-limit.ts`. This first layer is intentionally process-local so
 * ordinary reads and authenticated staff actions do not add two database
 * statements to every request. In a serverless deployment each instance has
 * its own ceiling, so the durable per-flow limits and the platform firewall
 * remain the controls for distributed abuse.
 */
export class FixedWindowEndpointLimiter {
  private readonly counters = new Map<string, Counter>();

  constructor(private readonly maxEntries = 50_000) {}

  consume(
    key: string,
    policy: EndpointRateLimitPolicy,
    now = Date.now(),
  ): EndpointRateLimitDecision {
    let counter = this.counters.get(key);
    if (!counter || now >= counter.resetAt) {
      this.makeRoom(now, key);
      counter = { count: 0, resetAt: now + policy.windowMs };
      this.counters.set(key, counter);
    }

    counter.count += 1;
    const allowed = counter.count <= policy.limit;
    const resetAfterSeconds = Math.max(
      1,
      Math.ceil((counter.resetAt - now) / 1_000),
    );

    return {
      allowed,
      limit: policy.limit,
      remaining: Math.max(0, policy.limit - counter.count),
      retryAfterSeconds: allowed ? 0 : resetAfterSeconds,
      resetAfterSeconds,
    };
  }

  private makeRoom(now: number, incomingKey: string): void {
    if (this.counters.has(incomingKey) || this.counters.size < this.maxEntries) {
      return;
    }

    for (const [key, counter] of this.counters) {
      if (now >= counter.resetAt) this.counters.delete(key);
    }

    while (this.counters.size >= this.maxEntries) {
      const oldestKey = this.counters.keys().next().value as string | undefined;
      if (!oldestKey) break;
      this.counters.delete(oldestKey);
    }
  }
}

const MINUTE_MS = 60_000;

export const ENDPOINT_RATE_LIMITS = {
  read: { limit: 900, windowMs: MINUTE_MS },
  write: { limit: 300, windowMs: MINUTE_MS },
} as const satisfies Record<string, EndpointRateLimitPolicy>;

export function endpointPolicy(method: string): EndpointRateLimitPolicy {
  return method === "GET" || method === "HEAD" || method === "OPTIONS"
    ? ENDPOINT_RATE_LIMITS.read
    : ENDPOINT_RATE_LIMITS.write;
}
