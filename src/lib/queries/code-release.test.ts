import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  q: vi.fn(),
  one: vi.fn(),
  exec: vi.fn(),
  withTransaction: vi.fn(),
  query: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/mysql", () => ({
  q: db.q,
  one: db.one,
  exec: db.exec,
  withTransaction: db.withTransaction,
}));

import { releaseRedemptionForRegistration } from "./dropin-codes";
import { reclaimPromoForRegistration, releasePromoForRegistration } from "./promo-codes";

describe("registration code release", () => {
  beforeEach(() => {
    for (const mock of Object.values(db)) mock.mockReset();
    db.withTransaction.mockImplementation(
      async (work: (conn: { query: typeof db.query }) => Promise<unknown>) =>
        work({ query: db.query })
    );
  });

  it("restores a drop-in use in the same transaction that removes its redemption", async () => {
    db.query
      .mockResolvedValueOnce([[{ id: "redemption", code_id: "code" }], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    await releaseRedemptionForRegistration("registration");

    expect(db.withTransaction).toHaveBeenCalledOnce();
    expect(db.query).toHaveBeenCalledTimes(3);
    expect(db.query.mock.calls[0][0]).toContain("FOR UPDATE");
    expect(db.query.mock.calls[1][0]).toContain("DELETE FROM dtl_dropin_code_redemptions");
    expect(db.query.mock.calls[2][0]).toContain("usesRemaining = usesRemaining + 1");
  });

  it("restores a promo use in the same transaction that releases its redemption", async () => {
    db.query
      .mockResolvedValueOnce([[{ id: "redemption", promo_id: "promo" }], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    await releasePromoForRegistration("registration");

    expect(db.withTransaction).toHaveBeenCalledOnce();
    expect(db.query).toHaveBeenCalledTimes(3);
    expect(db.query.mock.calls[0][0]).toContain("FOR UPDATE");
    expect(db.query.mock.calls[0][0]).toContain("releasedAt IS NULL");
    // Stamped, not deleted: the row is the record of which code was used.
    expect(db.query.mock.calls[1][0]).toContain("SET releasedAt = UTC_TIMESTAMP()");
    expect(db.query.mock.calls[1][0]).not.toContain("DELETE");
    expect(db.query.mock.calls[2][0]).toContain("usesRemaining = usesRemaining + 1");
  });

  it("takes the use back and clears the stamp when a booking is restored", async () => {
    db.query
      .mockResolvedValueOnce([[{ id: "redemption", promo_id: "promo" }], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    await expect(reclaimPromoForRegistration("registration")).resolves.toBe(true);

    expect(db.query.mock.calls[0][0]).toContain("releasedAt IS NOT NULL");
    expect(db.query.mock.calls[1][0]).toContain("usesRemaining = usesRemaining - 1");
    expect(db.query.mock.calls[1][0]).toContain("usesRemaining > 0");
    expect(db.query.mock.calls[2][0]).toContain("SET releasedAt = NULL");
  });

  it("leaves the stamp when the code has no uses left to take", async () => {
    db.query
      .mockResolvedValueOnce([[{ id: "redemption", promo_id: "promo" }], []])
      .mockResolvedValueOnce([{ affectedRows: 0 }, []]);

    await expect(reclaimPromoForRegistration("registration")).resolves.toBe(false);
    expect(db.query).toHaveBeenCalledTimes(2);
  });

  it("does nothing on restore when no code was released", async () => {
    db.query.mockResolvedValueOnce([[], []]);
    await expect(reclaimPromoForRegistration("registration")).resolves.toBe(false);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it("treats an unapplied optional redemption-table migration as no reserved use", async () => {
    db.withTransaction.mockRejectedValueOnce({ code: "ER_NO_SUCH_TABLE" });

    await expect(releaseRedemptionForRegistration("registration")).resolves.toBeUndefined();
  });
});
