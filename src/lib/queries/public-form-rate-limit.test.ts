import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ exec: vi.fn(), one: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/mysql", () => db);

import { hitPublicFormRateLimit } from "./rate-limit";
import { bucketKey, RATE_LIMITS } from "@/lib/rate-limit";

describe("public inquiry limits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.exec.mockResolvedValue({ affectedRows: 1 });
    db.one.mockResolvedValue({ hits: 1, retry_after: 3600 });
  });

  it("counts IP and normalized recipient independently", async () => {
    await expect(hitPublicFormRateLimit("198.51.100.1", " Person@EXAMPLE.COM ")).resolves.toMatchObject({ allowed: true });
    expect(db.exec.mock.calls[0][1][0]).toBe(bucketKey(RATE_LIMITS.publicForm, "198.51.100.1"));
    expect(db.exec.mock.calls[1][1][0]).toBe(bucketKey(RATE_LIMITS.publicFormRecipient, "person@example.com"));
  });

  it("blocks before spending the recipient allowance when the caller is throttled", async () => {
    db.one.mockResolvedValue({ hits: 21, retry_after: 400 });
    await expect(hitPublicFormRateLimit("198.51.100.1", "person@example.com")).resolves.toEqual({ allowed: false, retryAfterSeconds: 400 });
    expect(db.exec).toHaveBeenCalledTimes(1);
  });

  it("blocks a recipient flooded from different IPs or inquiry forms", async () => {
    db.one.mockResolvedValueOnce({ hits: 1, retry_after: 3600 }).mockResolvedValueOnce({ hits: 6, retry_after: 800 });
    await expect(hitPublicFormRateLimit("203.0.113.9", "person@example.com", RATE_LIMITS.contactForm)).resolves.toEqual({ allowed: false, retryAfterSeconds: 800 });
    expect(db.exec.mock.calls[1][1][0]).toBe(bucketKey(RATE_LIMITS.publicFormRecipient, "person@example.com"));
  });
});
