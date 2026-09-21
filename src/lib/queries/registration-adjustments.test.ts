import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const { query, transaction } = vi.hoisted(() => ({ query: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/db/mysql", () => ({ withTransaction: transaction }));
import { adjustRegistration } from "./registration-adjustments";

const paid = { status: "paid", amountCents: 25000, paymentMethod: "manual", deletedAt: null, refundedAt: null };
beforeEach(() => {
  query.mockReset(); transaction.mockReset();
  transaction.mockImplementation(async fn => fn({ query }));
  query.mockResolvedValue([[]]);
});

describe("registration adjustments", () => {
  it("locks and cancels a paid test booking without erasing its payment amount", async () => {
    query.mockResolvedValueOnce([[paid]]);
    expect(await adjustRegistration("42", { kind: "delete" }, "staff@example.com")).toEqual({ ok: true });
    expect(query.mock.calls[0][0]).toContain("FOR UPDATE");
    expect(query.mock.calls[1][0]).toContain("status = 'cancelled', deletedAt");
    expect(query.mock.calls[1][0]).not.toContain("amountCents");
  });
  it("recovers deleted history without putting the person back on a roster", async () => {
    query.mockResolvedValueOnce([[{ ...paid, status: "cancelled", deletedAt: "2026-09-17" }]]);
    expect((await adjustRegistration("42", { kind: "undelete" }, "staff@example.com")).ok).toBe(true);
    expect(query.mock.calls[1][0]).toBe("UPDATE dtl_registrations SET deletedAt = NULL WHERE id = ?");
    expect(query).toHaveBeenCalledTimes(2);
  });
  it("rejects an already recorded refund without overwriting the audit fields", async () => {
    query.mockResolvedValueOnce([[{ ...paid, status: "cancelled", refundedAt: "2026-09-17" }]]);
    expect((await adjustRegistration("42", { kind: "refund", amount: "100", givenOn: "2026-09-17", reference: "Cash" }, "staff@example.com")).ok).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
  });
  it("will not label a pending payment as refunded", async () => {
    query.mockResolvedValueOnce([[{ ...paid, status: "pending_payment" }]]);
    expect((await adjustRegistration("42", { kind: "refund", amount: "100", givenOn: "2026-09-17", reference: "Cash" }, "staff@example.com")).ok).toBe(false);
    expect(query).toHaveBeenCalledTimes(1);
  });
  it("records who returned how much, then releases redeemed uses in the transaction", async () => {
    query.mockResolvedValueOnce([[paid]])
      .mockResolvedValueOnce([{}])
      .mockResolvedValueOnce([[{ id: 7, promoId: 8 }]])
      .mockResolvedValueOnce([{}]).mockResolvedValueOnce([{}])
      .mockResolvedValueOnce([[{ id: 9, codeId: 10 }]]);
    expect((await adjustRegistration("42", { kind: "refund", amount: "100", givenOn: "2026-09-01", reference: " Cash receipt " }, "staff@example.com")).ok).toBe(true);
    expect(query.mock.calls[1][1]).toEqual(["2026-09-01", 10000, "Cash receipt", "staff@example.com", "42"]);
    expect(query.mock.calls[4][1]).toEqual([8]);
    expect(query.mock.calls[7][1]).toEqual([10]);
  });
  it("propagates a failed code release so the transaction rolls back", async () => {
    query.mockResolvedValueOnce([[paid]]).mockResolvedValueOnce([{}]).mockRejectedValueOnce(new Error("DB unavailable"));
    await expect(adjustRegistration("42", { kind: "delete" }, "staff@example.com")).rejects.toThrow("DB unavailable");
  });
});
