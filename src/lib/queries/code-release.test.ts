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
import { releasePromoForRegistration } from "./promo-codes";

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

  it("restores a promo use in the same transaction that removes its redemption", async () => {
    db.query
      .mockResolvedValueOnce([[{ id: "redemption", promo_id: "promo" }], []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []])
      .mockResolvedValueOnce([{ affectedRows: 1 }, []]);

    await releasePromoForRegistration("registration");

    expect(db.withTransaction).toHaveBeenCalledOnce();
    expect(db.query).toHaveBeenCalledTimes(3);
    expect(db.query.mock.calls[0][0]).toContain("FOR UPDATE");
    expect(db.query.mock.calls[1][0]).toContain("DELETE FROM dtl_promo_redemptions");
    expect(db.query.mock.calls[2][0]).toContain("usesRemaining = usesRemaining + 1");
  });

  it("treats an unapplied optional redemption-table migration as no reserved use", async () => {
    db.withTransaction.mockRejectedValueOnce({ code: "ER_NO_SUCH_TABLE" });

    await expect(releaseRedemptionForRegistration("registration")).resolves.toBeUndefined();
  });
});
