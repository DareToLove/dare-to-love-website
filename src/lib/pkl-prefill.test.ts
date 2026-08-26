import { describe, expect, it } from "vitest";
import { signBody, verifySignature } from "./rewards";
import {
  PKL_STATE_PATTERN,
  buildPrefillRequest,
  isValidPklState,
  parsePrefillResponse,
  pklFailureMessage,
  pklStartUrl,
  prefillDefaultsFrom,
  statusToFailure,
} from "./pkl-prefill";

const SECRET = "a-shared-secret-at-least-32-bytes-long";

const PROFILE = {
  memberId: "pkl_9214",
  name: "Marco Rossi",
  email: "Marco.Rossi@Example.com",
  phone: "905-555-0100",
  dateOfBirth: "1968-04-02",
  city: "Brampton",
  region: "ON",
  skillLevel: "Novice (3.0 - 3.25)",
  emergencyContactName: "Sofia Rossi",
  emergencyContactPhone: "905-555-0111",
  medicalNotes: "Asthma - inhaler in my bag.",
};

describe("isValidPklState", () => {
  it("accepts the documented shape", () => {
    expect(PKL_STATE_PATTERN.source).toBe("^[A-Za-z0-9_-]{1,64}$");
    expect(isValidPklState("412")).toBe(true);
    expect(isValidPklState("a-b_C9")).toBe(true);
    expect(isValidPklState("x".repeat(64))).toBe(true);
  });

  it("refuses anything the contract says is dropped", () => {
    expect(isValidPklState("")).toBe(false);
    expect(isValidPklState("x".repeat(65))).toBe(false);
    expect(isValidPklState("has space")).toBe(false);
    expect(isValidPklState("../etc")).toBe(false);
    expect(isValidPklState("https://evil.example")).toBe(false);
  });
});

describe("pklStartUrl", () => {
  it("sends the player to the start route", () => {
    expect(pklStartUrl("https://pklballplus.com/api/dtl/start", null)).toBe(
      "https://pklballplus.com/api/dtl/start"
    );
  });

  it("carries the drop-in they came from as opaque state", () => {
    expect(pklStartUrl("https://pklballplus.com/api/dtl/start", "412")).toBe(
      "https://pklballplus.com/api/dtl/start?state=412"
    );
  });

  it("drops state PKLball+ would drop anyway rather than sending junk", () => {
    expect(pklStartUrl("https://pklballplus.com/api/dtl/start", "not valid")).toBe(
      "https://pklballplus.com/api/dtl/start"
    );
  });

  it("has nowhere to send anyone when the start URL is unset", () => {
    expect(pklStartUrl("", "412")).toBeNull();
    expect(pklStartUrl(undefined, "412")).toBeNull();
  });

  it("refuses a start URL that is not the documented endpoint", () => {
    // A misconfigured variable must not turn the club's own button into an
    // open redirect to wherever the value happens to point.
    expect(pklStartUrl("https://evil.example/collect", "412")).toBeNull();
    expect(pklStartUrl("javascript:alert(1)", null)).toBeNull();
  });
});

describe("buildPrefillRequest", () => {
  const now = new Date("2026-08-26T18:04:11.000Z");

  it("sends exactly the documented body", () => {
    const req = buildPrefillRequest("tok_abc", SECRET, now);
    expect(JSON.parse(req.body)).toEqual({
      token: "tok_abc",
      requestedAt: "2026-08-26T18:04:11.000Z",
    });
  });

  it("signs the raw bytes it will send, not a re-serialised copy", () => {
    const req = buildPrefillRequest("tok_abc", SECRET, now);
    // The peer verifies the signature itself rather than calling our helper, so
    // a helper that drifted from the documented scheme fails here.
    expect(verifySignature(req.body, req.signature, SECRET)).toBe(true);
    expect(req.signature).toBe(signBody(req.body, SECRET));
    expect(req.signature).toMatch(/^[0-9a-f]{64}$/);
  });

  it("regenerates requestedAt on every attempt", () => {
    const a = buildPrefillRequest("tok_abc", SECRET, new Date("2026-08-26T18:04:11.000Z"));
    const b = buildPrefillRequest("tok_abc", SECRET, new Date("2026-08-26T18:09:41.000Z"));
    // PKLball+ rejects a body outside a five-minute window, so a cached body
    // and a cached signature cannot be replayed on a retry.
    expect(a.body).not.toBe(b.body);
    expect(a.signature).not.toBe(b.signature);
  });
});

describe("statusToFailure", () => {
  it("maps every documented status", () => {
    expect(statusToFailure(400)).toBe("bad_request");
    expect(statusToFailure(401)).toBe("unsigned");
    expect(statusToFailure(404)).toBe("expired");
    expect(statusToFailure(503)).toBe("unavailable");
    expect(statusToFailure(500)).toBe("error");
  });

  it("treats an undocumented status as a plain error rather than trusting it", () => {
    expect(statusToFailure(418)).toBe("error");
    expect(statusToFailure(302)).toBe("error");
  });
});

describe("pklFailureMessage", () => {
  const markers = ["unavailable", "throttled", "error", "bad_request", "unsigned", "expired"] as const;

  it("tells the player what to do next, in every case", () => {
    for (const marker of markers) {
      const message = pklFailureMessage(marker);
      expect(message).toBeTruthy();
      // The action is always the same and always available: the form is right
      // there and works signed out.
      expect(message).toMatch(/fill|below|type/i);
    }
  });

  it("never shows a status code, a token or a header name to a player", () => {
    for (const marker of markers) {
      expect(pklFailureMessage(marker)).not.toMatch(/40[0-9]|50[0-9]|token|signature|HMAC/i);
    }
  });

  it("says a used link is used, because that one the player can act on", () => {
    expect(pklFailureMessage("expired")).toMatch(/again/i);
  });

  it("says nothing when nothing failed", () => {
    expect(pklFailureMessage(null)).toBeNull();
    expect(pklFailureMessage(undefined)).toBeNull();
  });

  it("falls back to a plain message for a marker someone typed by hand", () => {
    expect(pklFailureMessage("banana")).toBeTruthy();
  });
});

describe("parsePrefillResponse", () => {
  it("accepts the documented envelope", () => {
    const res = parsePrefillResponse({ profile: PROFILE });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.profile.name).toBe("Marco Rossi");
  });

  it("accepts a profile whose every optional field is null", () => {
    const res = parsePrefillResponse({
      profile: {
        memberId: "pkl_1",
        name: null,
        email: null,
        phone: null,
        dateOfBirth: null,
        city: null,
        region: null,
        skillLevel: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        medicalNotes: null,
      },
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.profile.phone).toBeNull();
  });

  it("refuses a body that is not the documented envelope", () => {
    expect(parsePrefillResponse(null).ok).toBe(false);
    expect(parsePrefillResponse("nope").ok).toBe(false);
    expect(parsePrefillResponse({}).ok).toBe(false);
    expect(parsePrefillResponse({ profile: "nope" }).ok).toBe(false);
  });

  it("drops a field of the wrong type instead of putting it in the form", () => {
    const res = parsePrefillResponse({ profile: { ...PROFILE, phone: 9055550100 } });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.profile.phone).toBeNull();
  });
});

describe("prefillDefaultsFrom", () => {
  const parsed = parsePrefillResponse({ profile: PROFILE });
  const profile = parsed.ok ? parsed.profile : null;

  it("fills the form fields the club actually asks for", () => {
    expect(profile).not.toBeNull();
    expect(prefillDefaultsFrom(profile!)).toEqual({
      firstName: "Marco",
      lastName: "Rossi",
      email: "marco.rossi@example.com",
      phone: "905-555-0100",
      dob: "1968-04-02",
      skillLevel: "Novice (3.0 - 3.25)",
      city: "Brampton",
      emergencyName: "Sofia Rossi",
      emergencyPhone: "905-555-0111",
    });
  });

  it("never carries medicalNotes into the form", () => {
    // medicalNotes comes back over the wire, and the club's rule is that health
    // is asked fresh at every booking. The safer reading wins: ask again. See
    // the note in src/lib/pkl-prefill.ts.
    const filled = prefillDefaultsFrom(profile!) as unknown as Record<string, unknown>;
    expect(Object.keys(filled).some((k) => /medical|allerg|health/i.test(k))).toBe(false);
    expect(JSON.stringify(filled)).not.toMatch(/asthma|inhaler|medical/i);
  });

  it("falls back to the region when PKLball+ has no city", () => {
    const res = parsePrefillResponse({ profile: { ...PROFILE, city: null, region: "Ontario" } });
    expect(res.ok).toBe(true);
    if (res.ok) expect(prefillDefaultsFrom(res.profile).city).toBe("Ontario");
  });

  it("leaves a missing field empty rather than showing the word null", () => {
    const res = parsePrefillResponse({
      profile: { ...PROFILE, name: null, phone: null, city: null, region: null },
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const filled = prefillDefaultsFrom(res.profile);
    expect(filled.firstName).toBe("");
    expect(filled.lastName).toBe("");
    expect(filled.phone).toBe("");
    expect(filled.city).toBe("");
  });
});
