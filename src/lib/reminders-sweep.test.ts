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
      skippedReason: "outside send window",
    });
  });
});
