import { describe, it, expect } from "vitest";
import {
  describeEvent,
  summarizeSecurityLog,
  summaryHeadline,
  REPEAT_THRESHOLD,
  type SecurityLogEntry,
} from "./security-log";

const NOW = "2026-08-20 18:00:00";

let seq = 0;
function row(over: Partial<SecurityLogEntry> = {}): SecurityLogEntry {
  seq += 1;
  return {
    id: String(seq),
    at: "2026-08-20 12:00:00",
    event: "login.success",
    actor_email: "staff@example.com",
    ip: "1.1.1.1",
    detail: null,
    ...over,
  };
}

describe("describeEvent", () => {
  it("puts every logged event into plain English", () => {
    expect(describeEvent("login.wrong_role").label).toBe("Signed in at the wrong door");
    expect(describeEvent("webhook.bad_signature").label).toBe(
      "Rejected a forged payment notice"
    );
  });

  it("grades routine noise below the things worth chasing", () => {
    expect(describeEvent("login.success").tone).toBe("routine");
    expect(describeEvent("export.registrations").tone).toBe("watch");
    expect(describeEvent("login.throttled").tone).toBe("alert");
  });

  it("shows an unknown event rather than hiding it", () => {
    // A row written by a newer deploy, or an event since renamed. It must never
    // be styled as routine just because this table has not heard of it.
    const unknown = describeEvent("session.hijacked");
    expect(unknown.label).toBe("session.hijacked");
    expect(unknown.tone).toBe("watch");
  });
});

describe("summarizeSecurityLog", () => {
  it("counts nothing when there is nothing", () => {
    const s = summarizeSecurityLog([], NOW);
    expect(s.total).toBe(0);
    expect(s.repeatOffenders).toEqual([]);
  });

  it("ignores anything older than the window", () => {
    const rows = [
      row({ event: "login.failure", at: "2026-08-20 17:00:00" }),
      row({ event: "login.failure", at: "2026-08-18 17:00:00" }),
    ];
    expect(summarizeSecurityLog(rows, NOW).failedLogins).toBe(1);
  });

  it("counts every kind of throttle as blocked", () => {
    const rows = [
      row({ event: "login.throttled" }),
      row({ event: "code.throttled" }),
      row({ event: "registration.throttled" }),
      row({ event: "login.success" }),
    ];
    expect(summarizeSecurityLog(rows, NOW).blocked).toBe(3);
  });

  it("counts exports and forged webhooks separately", () => {
    const rows = [
      row({ event: "export.registrations" }),
      row({ event: "export.registrations" }),
      row({ event: "webhook.bad_signature" }),
    ];
    const s = summarizeSecurityLog(rows, NOW);
    expect(s.exports).toBe(2);
    expect(s.forgedWebhooks).toBe(1);
  });

  it("names an address only once it crosses the threshold", () => {
    const two = Array.from({ length: REPEAT_THRESHOLD - 1 }, () =>
      row({ event: "login.failure", ip: "9.9.9.9" })
    );
    expect(summarizeSecurityLog(two, NOW).repeatOffenders).toEqual([]);

    const enough = [...two, row({ event: "login.failure", ip: "9.9.9.9" })];
    expect(summarizeSecurityLog(enough, NOW).repeatOffenders).toEqual([
      { ip: "9.9.9.9", n: REPEAT_THRESHOLD },
    ]);
  });

  it("does not count successful sign-ins against an address", () => {
    // A busy admin signing in all day is not a repeat offender.
    const rows = Array.from({ length: 10 }, () =>
      row({ event: "login.success", ip: "2.2.2.2" })
    );
    expect(summarizeSecurityLog(rows, NOW).repeatOffenders).toEqual([]);
  });

  it("ranks the busiest address first", () => {
    const rows = [
      ...Array.from({ length: 3 }, () => row({ event: "login.failure", ip: "1.1.1.1" })),
      ...Array.from({ length: 5 }, () => row({ event: "code.throttled", ip: "2.2.2.2" })),
    ];
    expect(summarizeSecurityLog(rows, NOW).repeatOffenders).toEqual([
      { ip: "2.2.2.2", n: 5 },
      { ip: "1.1.1.1", n: 3 },
    ]);
  });

  it("skips rows with no address instead of grouping them together", () => {
    const rows = Array.from({ length: 5 }, () =>
      row({ event: "login.failure", ip: null })
    );
    const s = summarizeSecurityLog(rows, NOW);
    expect(s.failedLogins).toBe(5);
    expect(s.repeatOffenders).toEqual([]);
  });

  it("honours a wider window", () => {
    const rows = [row({ event: "login.failure", at: "2026-08-15 12:00:00" })];
    expect(summarizeSecurityLog(rows, NOW).failedLogins).toBe(0);
    expect(summarizeSecurityLog(rows, NOW, 24 * 7).failedLogins).toBe(1);
  });
});

describe("summaryHeadline", () => {
  it("says so plainly when the day was quiet", () => {
    expect(summaryHeadline(summarizeSecurityLog([], NOW))).toBe(
      "Nothing out of the ordinary in the last 24 hours."
    );
  });

  it("reads as a sentence, not a list of counters", () => {
    const rows = [
      row({ event: "login.failure" }),
      row({ event: "login.throttled" }),
      row({ event: "export.registrations" }),
    ];
    expect(summaryHeadline(summarizeSecurityLog(rows, NOW))).toBe(
      "1 failed sign-in, 1 blocked attempt and 1 list download in the last 24 hours."
    );
  });

  it("pluralises", () => {
    const rows = [row({ event: "login.failure" }), row({ event: "login.failure" })];
    expect(summaryHeadline(summarizeSecurityLog(rows, NOW))).toBe(
      "2 failed sign-ins in the last 24 hours."
    );
  });
});
