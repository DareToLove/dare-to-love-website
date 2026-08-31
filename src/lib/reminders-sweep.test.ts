import { beforeEach, describe, expect, it, vi } from "vitest";

const deps = vi.hoisted(() => ({
  claimReminder: vi.fn(),
  expireStaleEtransferRegistrations: vi.fn(),
  getCancelledRegistrationsWithReservedCodes: vi.fn(),
  getReminderCandidates: vi.fn(),
  unclaimReminder: vi.fn(),
  getRegistrationById: vi.fn(),
  sessionSummaryFor: vi.fn(),
  releaseRedemptionForRegistration: vi.fn(),
  releasePromoForRegistration: vi.fn(),
  runStripePendingSweep: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/queries/reminders", () => ({
  claimReminder: deps.claimReminder,
  expireStaleEtransferRegistrations: deps.expireStaleEtransferRegistrations,
  getCancelledRegistrationsWithReservedCodes: deps.getCancelledRegistrationsWithReservedCodes,
  getReminderCandidates: deps.getReminderCandidates,
  unclaimReminder: deps.unclaimReminder,
}));
vi.mock("@/lib/queries/registrations", () => ({
  getRegistrationById: deps.getRegistrationById,
  sessionSummaryFor: deps.sessionSummaryFor,
}));
vi.mock("@/lib/queries/dropin-codes", () => ({
  releaseRedemptionForRegistration: deps.releaseRedemptionForRegistration,
}));
vi.mock("@/lib/queries/promo-codes", () => ({
  releasePromoForRegistration: deps.releasePromoForRegistration,
}));
vi.mock("@/lib/queries/stripe-sweep", () => ({
  runStripePendingSweep: deps.runStripePendingSweep,
}));
vi.mock("@/lib/email/send", () => ({ sendEmail: deps.sendEmail }));
vi.mock("@/lib/email/templates", () => ({ paymentReminderHtml: vi.fn() }));

import { runPaymentReminderSweep } from "./reminders-sweep";

describe("runPaymentReminderSweep", () => {
  beforeEach(() => {
    for (const dependency of Object.values(deps)) dependency.mockReset();
    deps.expireStaleEtransferRegistrations.mockResolvedValue([]);
    deps.getCancelledRegistrationsWithReservedCodes.mockResolvedValue([]);
    deps.releaseRedemptionForRegistration.mockResolvedValue(undefined);
    deps.releasePromoForRegistration.mockResolvedValue(undefined);
    deps.getReminderCandidates.mockResolvedValue([]);
    deps.runStripePendingSweep.mockResolvedValue({
      checked: 0,
      paid: [],
      expired: [],
      waiting: [],
    });
  });

  it("releases stale capacity even outside the email send window", async () => {
    deps.expireStaleEtransferRegistrations.mockResolvedValue(["expired-registration"]);
    deps.getCancelledRegistrationsWithReservedCodes.mockResolvedValue(["expired-registration"]);

    const result = await runPaymentReminderSweep(new Date("2026-07-15T06:00:00Z"));

    expect(deps.releaseRedemptionForRegistration).toHaveBeenCalledWith("expired-registration");
    expect(deps.releasePromoForRegistration).toHaveBeenCalledWith("expired-registration");
    expect(deps.getReminderCandidates).not.toHaveBeenCalled();
    expect(result).toEqual({
      found: 0,
      sent: 0,
      expired: ["expired-registration"],
      skipped: [],
      stripe: { checked: 0, paid: [], expired: [], waiting: [] },
      skippedReason: "outside send window",
    });
  });

  it("settles abandoned card bookings even outside the email send window", async () => {
    // The hole this closes: an abandoned card checkout used to hold its drop-in
    // and promo code uses for good whenever Stripe's expiry webhook never
    // arrived, because the sweep only ever expired e-transfers.
    deps.runStripePendingSweep.mockResolvedValue({
      checked: 3,
      paid: ["paid-after-missed-webhook"],
      expired: ["abandoned-checkout"],
      waiting: ["still-settling: Stripe says status=complete payment=unpaid"],
    });

    const result = await runPaymentReminderSweep(new Date("2026-07-15T06:00:00Z"));

    expect(deps.runStripePendingSweep).toHaveBeenCalled();
    expect(result.stripe.expired).toEqual(["abandoned-checkout"]);
    expect(result.stripe.paid).toEqual(["paid-after-missed-webhook"]);
  });

  it("still sweeps card bookings when there are no e-transfers to expire", async () => {
    await runPaymentReminderSweep(new Date("2026-07-15T14:00:00Z"));

    expect(deps.runStripePendingSweep).toHaveBeenCalledTimes(1);
  });
});
