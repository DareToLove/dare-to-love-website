import { describe, expect, it } from "vitest";
import {
  endpointPolicy,
  FixedWindowEndpointLimiter,
} from "./endpoint-rate-limit";

describe("FixedWindowEndpointLimiter", () => {
  it("blocks attempts over the policy and reports when to retry", () => {
    const limiter = new FixedWindowEndpointLimiter();
    const policy = { limit: 2, windowMs: 10_000 };

    expect(limiter.consume("caller", policy, 1_000)).toMatchObject({
      allowed: true,
      remaining: 1,
    });
    expect(limiter.consume("caller", policy, 2_000)).toMatchObject({
      allowed: true,
      remaining: 0,
    });
    expect(limiter.consume("caller", policy, 3_000)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 8,
    });
  });

  it("starts a fresh allowance after the fixed window", () => {
    const limiter = new FixedWindowEndpointLimiter();
    const policy = { limit: 1, windowMs: 1_000 };

    expect(limiter.consume("caller", policy, 1_000).allowed).toBe(true);
    expect(limiter.consume("caller", policy, 1_500).allowed).toBe(false);
    expect(limiter.consume("caller", policy, 2_000).allowed).toBe(true);
  });

  it("uses separate generous policies for reads and writes", () => {
    expect(endpointPolicy("GET").limit).toBeGreaterThan(
      endpointPolicy("POST").limit,
    );
    expect(endpointPolicy("HEAD")).toBe(endpointPolicy("GET"));
    expect(endpointPolicy("DELETE")).toBe(endpointPolicy("POST"));
  });

  it("bounds its key set even when callers continually change identifiers", () => {
    const limiter = new FixedWindowEndpointLimiter(2);
    const policy = { limit: 1, windowMs: 60_000 };

    limiter.consume("one", policy, 1_000);
    limiter.consume("two", policy, 1_000);
    limiter.consume("three", policy, 1_000);

    // The oldest key was evicted, so it receives a fresh first attempt.
    expect(limiter.consume("one", policy, 1_001).allowed).toBe(true);
  });
});
