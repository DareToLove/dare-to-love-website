import { describe, it, expect, vi } from "vitest";
import { verifyHuman, TURNSTILE_FIELD } from "./turnstile";

const form = (token?: string) => {
  const f = new FormData();
  if (token !== undefined) f.set(TURNSTILE_FIELD, token);
  return f;
};
const answer = (body: unknown) =>
  vi.fn().mockResolvedValue({ json: async () => body }) as unknown as typeof fetch;
const env = { TURNSTILE_SECRET_KEY: "secret" };

describe("verifyHuman", () => {
  it("lets everything through until the keys are configured", async () => {
    const fetcher = answer({ success: false });
    expect(await verifyHuman(form(), "1.2.3.4", {}, fetcher)).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refuses a submission that never ran the widget, without asking Cloudflare", async () => {
    const fetcher = answer({ success: true });
    expect(await verifyHuman(form(), "1.2.3.4", env, fetcher)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("passes a token Cloudflare accepts and refuses one it rejects", async () => {
    expect(await verifyHuman(form("t"), "1.2.3.4", env, answer({ success: true }))).toBe(true);
    expect(await verifyHuman(form("t"), "1.2.3.4", env, answer({ success: false }))).toBe(false);
  });

  it("sends the secret, the token and the visitor's address", async () => {
    const fetcher = answer({ success: true });
    await verifyHuman(form("tok"), "1.2.3.4", env, fetcher);
    const body = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body as URLSearchParams;
    expect(body.get("secret")).toBe("secret");
    expect(body.get("response")).toBe("tok");
    expect(body.get("remoteip")).toBe("1.2.3.4");
  });

  it("does not close the forms when Cloudflare is unreachable", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("down")) as unknown as typeof fetch;
    expect(await verifyHuman(form("t"), "1.2.3.4", env, fetcher)).toBe(true);
  });
});
