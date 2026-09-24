import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  limit: vi.fn(), exec: vi.fn(), one: vi.fn(), auth: vi.fn(), after: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "198.51.100.1" }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/queries/rate-limit", () => ({ hitPublicFormRateLimit: mocks.limit }));
vi.mock("@/lib/db/mysql", () => ({ exec: mocks.exec, one: mocks.one }));
vi.mock("@/lib/db/server", () => ({ getSupabaseAdmin: mocks.auth }));
vi.mock("@/lib/queries/application-drafts", () => ({ deleteDraft: vi.fn() }));
vi.mock("@/lib/email/send", () => ({ sendEmail: vi.fn(), adminNotifyEmail: () => "staff@example.com" }));

import { submitVolunteerApplication } from "@/app/(public)/volunteer/actions";
import { submitVendorApplication } from "@/app/(public)/partners/join/actions";

describe("public application abuse guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.limit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });
  });

  it("does not save or send a throttled volunteer submission", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ name: "Sam Rivera", email: "sam@example.ca", phone: "9055550142", roles: "Coach" })) form.set(key, value);
    await expect(submitVolunteerApplication(form)).rejects.toThrow("Too%20many%20tries");
    expect(mocks.limit).toHaveBeenCalledWith("198.51.100.1", "sam@example.ca");
    expect(mocks.exec).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("does not create a Supabase account, save or send a throttled partner submission", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries({
      businessName: "Bolton Paddle", serviceType: "Sports equipment & apparel",
      contactName: "Jamie Lee", email: "jamie@example.ca", phone: "9055550142",
      address: "12 King St W, Bolton", serviceArea: "Bolton", description: "Paddles and court shoes.",
      password: "goodpass1", confirm: "goodpass1",
    })) form.set(key, value);
    await expect(submitVendorApplication(form)).rejects.toThrow("Too%20many%20tries");
    expect(mocks.limit).toHaveBeenCalledWith("198.51.100.1", "jamie@example.ca");
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(mocks.exec).not.toHaveBeenCalled();
    expect(mocks.one).not.toHaveBeenCalled();
    expect(mocks.after).not.toHaveBeenCalled();
  });
});
