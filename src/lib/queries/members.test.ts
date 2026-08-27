import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  one: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/member-key", () => ({
  normalizeEmail: (value: string) => value.trim().toLowerCase(),
  normalizeName: (value: string) => value.trim().toLowerCase(),
}));
vi.mock("@/lib/db/mysql", () => ({
  q: vi.fn(),
  exec: vi.fn(),
  one: db.one,
}));

import { getMemberHealth } from "./members";

describe("getMemberHealth", () => {
  beforeEach(() => db.one.mockReset());

  it("selects the latest declaration even when the newest answers are blank", async () => {
    db.one.mockResolvedValue(null);

    await getMemberHealth("Player@Example.com", "Player Name");

    const [query] = db.one.mock.calls[0] as [string, unknown[]];
    expect(query).toContain("ORDER BY r.createdAt DESC");
    expect(query).not.toContain("pd.allergies IS NOT NULL");
    expect(query).not.toContain("pd.medicalNotes IS NOT NULL");
  });
});
