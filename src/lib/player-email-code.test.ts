import { beforeEach, describe, expect, it, vi } from "vitest";

const deps = vi.hoisted(() => ({
  generateLink: vi.fn(),
  sendEmailWithStatus: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/server", () => ({
  getSupabaseAdmin: () => ({ auth: { admin: { generateLink: deps.generateLink } } }),
}));
vi.mock("@/lib/email/send", () => ({ sendEmailWithStatus: deps.sendEmailWithStatus }));
vi.mock("@/lib/site-url", () => ({
  publicSiteOrigin: () => "https://daretolovesports.ca",
  playerEmailLinkRedirectUrl: () => "https://daretolovesports.ca/auth/email-link",
}));

import { issuePlayerEmailCode } from "./player-email-code";

describe("issuePlayerEmailCode", () => {
  beforeEach(() => {
    deps.generateLink.mockReset();
    deps.sendEmailWithStatus.mockReset();
  });

  it("generates an OTP but sends only the branded code email", async () => {
    deps.generateLink.mockResolvedValue({
      data: {
        user: { id: "player-id" },
        properties: { email_otp: "12345678", action_link: "https://never-sent.example" },
      },
      error: null,
    });
    deps.sendEmailWithStatus.mockResolvedValue(true);

    await expect(issuePlayerEmailCode("player@example.com")).resolves.toEqual({
      ok: true,
      userId: "player-id",
    });
    expect(deps.generateLink).toHaveBeenCalledWith(
      expect.objectContaining({ type: "magiclink", email: "player@example.com" })
    );
    expect(deps.sendEmailWithStatus).toHaveBeenCalledWith(
      "player@example.com",
      "Your DARE to LOVE sign-in code",
      expect.stringContaining("12345678")
    );
    expect(deps.sendEmailWithStatus.mock.calls[0][2]).not.toContain("never-sent.example");
  });

  it("reports delivery failure instead of pretending a code was sent", async () => {
    deps.generateLink.mockResolvedValue({
      data: { user: { id: "player-id" }, properties: { email_otp: "12345678" } },
      error: null,
    });
    deps.sendEmailWithStatus.mockResolvedValue(false);

    await expect(issuePlayerEmailCode("player@example.com")).resolves.toEqual({
      ok: false,
      reason: "deliver",
    });
  });
});
