import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  q: vi.fn(),
  exec: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/mysql", () => db);

import {
  expireStaleEtransferRegistrations,
  getCancelledRegistrationsWithReservedCodes,
} from "./reminders";

describe("expireStaleEtransferRegistrations", () => {
  beforeEach(() => {
    db.q.mockReset();
    db.exec.mockReset();
  });

  it("returns only pending rows won by its guarded update", async () => {
    db.q.mockResolvedValue([{ id: "stale" }, { id: "paid-during-race" }]);
    db.exec.mockResolvedValueOnce({ affectedRows: 1 }).mockResolvedValueOnce({ affectedRows: 0 });

    await expect(expireStaleEtransferRegistrations()).resolves.toEqual(["stale"]);
    expect(db.exec).toHaveBeenCalledTimes(2);
    expect(db.exec.mock.calls[0][0]).toContain("status = 'pending_payment'");
    expect(db.exec.mock.calls[0][0]).toContain("paymentMethod = 'etransfer'");
  });

  it("finds cancelled registrations whose code release needs retrying", async () => {
    db.q
      .mockResolvedValueOnce([
        { table_name: "dtl_dropin_code_redemptions" },
        { table_name: "dtl_promo_redemptions" },
      ])
      .mockResolvedValueOnce([{ id: "cancelled-with-code" }]);

    await expect(getCancelledRegistrationsWithReservedCodes()).resolves.toEqual([
      "cancelled-with-code",
    ]);
    expect(db.q.mock.calls[1][0]).toContain("r.status = 'cancelled'");
    expect(db.q.mock.calls[1][0]).toContain("d.id IS NOT NULL OR p.id IS NOT NULL");
  });

  it("does no cleanup work before optional redemption tables are migrated", async () => {
    db.q.mockResolvedValue([]);

    await expect(getCancelledRegistrationsWithReservedCodes()).resolves.toEqual([]);
    expect(db.q).toHaveBeenCalledOnce();
  });
});
