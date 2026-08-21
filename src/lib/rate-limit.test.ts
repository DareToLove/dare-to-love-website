import { describe, expect, it } from "vitest";
import {
  RATE_LIMITS,
  bucketKey,
  clientIp,
  decide,
  retryMessage,
  retryMessageFromParam,
  type RateLimitPolicy,
} from "./rate-limit";

const POLICY: RateLimitPolicy = { name: "test", limit: 3, windowSeconds: 300 };

function headers(map: Record<string, string>) {
  return { get: (name: string) => map[name.toLowerCase()] ?? null };
}

describe("decide", () => {
  it("allows every attempt up to and including the limit", () => {
    for (const hits of [1, 2, 3]) {
      expect(decide(POLICY, hits, 120).allowed).toBe(true);
    }
  });

  it("blocks the attempt after the limit", () => {
    expect(decide(POLICY, 4, 120)).toEqual({ allowed: false, retryAfterSeconds: 120 });
  });

  it("never reports a zero wait to someone who is blocked", () => {
    // A window with a fraction of a second left must not invite an instant retry.
    expect(decide(POLICY, 4, 0).retryAfterSeconds).toBe(1);
    expect(decide(POLICY, 4, 0.2).retryAfterSeconds).toBe(1);
  });

  it("rounds a part-second wait up, so the retry lands after the reset", () => {
    expect(decide(POLICY, 4, 61.2).retryAfterSeconds).toBe(62);
  });

  it("reports no wait while the caller is still inside the allowance", () => {
    expect(decide(POLICY, 1, 300).retryAfterSeconds).toBe(0);
  });
});

describe("bucketKey", () => {
  it("gives one caller one bucket, however they capitalise or space it", () => {
    expect(bucketKey(POLICY, "Staff@Example.com")).toBe(bucketKey(POLICY, " staff@example.com "));
  });

  it("keeps separate policies on separate counters for the same caller", () => {
    expect(bucketKey(RATE_LIMITS.loginPerIp, "1.2.3.4")).not.toBe(
      bucketKey(RATE_LIMITS.seatHold, "1.2.3.4")
    );
  });

  it("does not store the identifier it is counting", () => {
    const key = bucketKey(POLICY, "staff@example.com");
    expect(key).not.toContain("staff@example.com");
    expect(key).not.toContain("example");
  });

  it("stays inside the key column however long the identifier is", () => {
    expect(bucketKey(POLICY, "a".repeat(4000)).length).toBeLessThanOrEqual(64);
  });
});

describe("retryMessage", () => {
  it("gives a wait rather than telling people to try later", () => {
    expect(retryMessage(600)).toContain("10 minutes");
  });

  it("rounds part-minutes up, so the advice is never too optimistic", () => {
    expect(retryMessage(61)).toContain("2 minutes");
  });

  it("says a minute rather than '1 minutes'", () => {
    expect(retryMessage(30)).toBe("Too many tries. Please wait a minute and try again.");
    expect(retryMessage(0)).toBe("Too many tries. Please wait a minute and try again.");
  });

  it("says nothing about which limit was hit or how many tries are left", () => {
    const message = retryMessage(120);
    expect(message).not.toMatch(/attempt|remaining|limit|password|code/i);
  });
});

describe("clientIp", () => {
  it("takes the client from the left of x-forwarded-for, not the proxy chain", () => {
    expect(clientIp(headers({ "x-forwarded-for": "203.0.113.7, 70.0.0.1, 10.0.0.1" }))).toBe(
      "203.0.113.7"
    );
  });

  it("trims the whitespace proxies leave behind", () => {
    expect(clientIp(headers({ "x-forwarded-for": "  203.0.113.7  " }))).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip", () => {
    expect(clientIp(headers({ "x-real-ip": "203.0.113.9" }))).toBe("203.0.113.9");
  });

  it("counts an unidentifiable caller instead of waving them through", () => {
    // A shared bucket still throttles; returning "" would have handed every
    // header-stripped request an unlimited allowance.
    expect(clientIp(headers({}))).toBe("unknown");
    expect(clientIp(headers({ "x-forwarded-for": "  ,  " }))).toBe("unknown");
  });
});

describe("RATE_LIMITS", () => {
  it("gives every policy its own namespace", () => {
    const names = Object.values(RATE_LIMITS).map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("leaves room for a group signing up from one venue address", () => {
    // See the note on the policy: a shared address is the normal case here, not
    // the suspicious one.
    expect(RATE_LIMITS.registration.limit).toBeGreaterThanOrEqual(24);
  });
});

describe("retryMessageFromParam", () => {
  it("reads the wait a redirect handed back", () => {
    expect(retryMessageFromParam("600")).toContain("10 minutes");
  });

  it("caps a hand-edited parameter, so the page never quotes an absurd wait", () => {
    expect(retryMessageFromParam("99999999")).toBe(retryMessageFromParam("3600"));
  });

  it("falls back to the shortest wait for junk, rather than rendering NaN", () => {
    for (const raw of ["", "abc", "-5", undefined, null, 600]) {
      expect(retryMessageFromParam(raw)).toBe(
        "Too many tries. Please wait a minute and try again."
      );
    }
  });
});
