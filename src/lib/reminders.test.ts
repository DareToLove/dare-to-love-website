import { describe, expect, it } from "vitest";
import {
  shouldRemind,
  shouldExpirePendingEtransfer,
  inSendWindow,
  torontoHour,
  REMINDER_AFTER_HOURS,
  PENDING_ETRANSFER_EXPIRE_AFTER_HOURS,
  type ReminderCandidate,
} from "./reminders";

const HOUR = 3600_000;
const NOW = new Date("2026-09-15T18:00:00Z");

function reg(over: Partial<ReminderCandidate> = {}): ReminderCandidate {
  return {
    id: "1",
    status: "pending_payment",
    payment_method: "etransfer",
    created_at: new Date(NOW.getTime() - 24 * HOUR).toISOString(),
    reminder_sent_at: null,
    ...over,
  };
}

describe("shouldRemind timestamp parsing", () => {
  // The pool runs dateStrings:true, so createdAt arrives as a bare MySQL
  // datetime with no zone marker. Read as local time it is hours off, and the
  // nudge fires early or late everywhere the host is not UTC.
  const mysqlStamp = "2026-09-14T18:00:00Z".replace("T", " ").replace("Z", "");

  it("reads a bare MySQL datetime as UTC, not local time", () => {
    expect(shouldRemind(reg({ created_at: mysqlStamp }), NOW)).toBe(true);
  });

  it("agrees with the equivalent ISO timestamp", () => {
    const iso = shouldRemind(reg({ created_at: "2026-09-14T18:00:00Z" }), NOW);
    expect(shouldRemind(reg({ created_at: mysqlStamp }), NOW)).toBe(iso);
  });

  it("declines rather than throwing on an unreadable timestamp", () => {
    expect(shouldRemind(reg({ created_at: "not a date" }), NOW)).toBe(false);
  });
});

describe("shouldRemind", () => {
  it("nudges an e-transfer left unpaid overnight", () => {
    expect(shouldRemind(reg(), NOW)).toBe(true);
  });

  it("holds off while they might still be in their banking app", () => {
    const fresh = reg({ created_at: new Date(NOW.getTime() - 2 * HOUR).toISOString() });
    expect(shouldRemind(fresh, NOW)).toBe(false);
  });

  it("never sends twice", () => {
    expect(shouldRemind(reg({ reminder_sent_at: "2026-09-15T09:00:00Z" }), NOW)).toBe(false);
  });

  it("leaves paid and cancelled registrations alone", () => {
    expect(shouldRemind(reg({ status: "paid" }), NOW)).toBe(false);
    expect(shouldRemind(reg({ status: "cancelled" }), NOW)).toBe(false);
  });

  it("does not chase an abandoned card checkout", () => {
    // Stripe expires the session and tells us by webhook; emailing about a
    // payment they backed out of is noise.
    expect(shouldRemind(reg({ payment_method: "stripe" }), NOW)).toBe(false);
  });

  it("stops reminding once the registration is ready to expire", () => {
    const old = reg({
      created_at: new Date(NOW.getTime() - PENDING_ETRANSFER_EXPIRE_AFTER_HOURS * HOUR).toISOString(),
    });
    expect(shouldRemind(old, NOW)).toBe(false);
  });

  it("includes the start and excludes the expiry boundary", () => {
    const atStart = reg({
      created_at: new Date(NOW.getTime() - REMINDER_AFTER_HOURS * HOUR).toISOString(),
    });
    const atEnd = reg({
      created_at: new Date(NOW.getTime() - PENDING_ETRANSFER_EXPIRE_AFTER_HOURS * HOUR).toISOString(),
    });
    expect(shouldRemind(atStart, NOW)).toBe(true);
    expect(shouldRemind(atEnd, NOW)).toBe(false);
  });
});

describe("shouldExpirePendingEtransfer", () => {
  it("expires an unpaid e-transfer hold at the boundary", () => {
    const stale = reg({
      created_at: new Date(NOW.getTime() - PENDING_ETRANSFER_EXPIRE_AFTER_HOURS * HOUR).toISOString(),
    });
    expect(shouldExpirePendingEtransfer(stale, NOW)).toBe(true);
  });

  it("restarts the clock from a restore or reminder stamp", () => {
    const threeWeeksOld = new Date(NOW.getTime() - 21 * 24 * HOUR).toISOString();
    const restoredYesterday = reg({
      created_at: threeWeeksOld,
      reminder_sent_at: new Date(NOW.getTime() - 24 * HOUR).toISOString(),
    });
    expect(shouldExpirePendingEtransfer(restoredYesterday, NOW)).toBe(false);
    const restoredLongAgo = reg({
      created_at: threeWeeksOld,
      reminder_sent_at: new Date(
        NOW.getTime() - PENDING_ETRANSFER_EXPIRE_AFTER_HOURS * HOUR
      ).toISOString(),
    });
    expect(shouldExpirePendingEtransfer(restoredLongAgo, NOW)).toBe(true);
  });

  it("leaves fresh, paid, cancelled, card, and malformed rows alone", () => {
    expect(shouldExpirePendingEtransfer(reg(), NOW)).toBe(false);
    expect(shouldExpirePendingEtransfer(reg({ status: "paid" }), NOW)).toBe(false);
    expect(shouldExpirePendingEtransfer(reg({ status: "cancelled" }), NOW)).toBe(false);
    expect(shouldExpirePendingEtransfer(reg({ payment_method: "stripe" }), NOW)).toBe(false);
    expect(shouldExpirePendingEtransfer(reg({ created_at: "not a date" }), NOW)).toBe(false);
  });
});

describe("inSendWindow", () => {
  it("reads the clock in Toronto, not UTC", () => {
    // 06:00 UTC is 02:00 in Toronto during EDT - the middle of the night.
    expect(torontoHour(new Date("2026-07-15T06:00:00Z"))).toBe(2);
    expect(inSendWindow(new Date("2026-07-15T06:00:00Z"))).toBe(false);
  });

  it("sends during the club's waking hours", () => {
    // 14:00 UTC is 10:00 EDT.
    expect(inSendWindow(new Date("2026-07-15T14:00:00Z"))).toBe(true);
  });

  it("stops for the evening", () => {
    // 01:00 UTC is 21:00 EDT the day before.
    expect(inSendWindow(new Date("2026-07-16T01:00:00Z"))).toBe(false);
  });

  it("still reads Toronto time in winter, when the offset changes", () => {
    // 14:00 UTC is 09:00 EST - inside the window only if EST is handled.
    expect(torontoHour(new Date("2026-01-15T14:00:00Z"))).toBe(9);
    expect(inSendWindow(new Date("2026-01-15T14:00:00Z"))).toBe(true);
  });
});
