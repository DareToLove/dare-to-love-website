import { describe, expect, it } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { config, proxy } from "./proxy";

describe("endpoint rate-limit proxy", () => {
  it("matches every Route Handler, export, and Server Action request", () => {
    expect(config.matcher[0]).toBe("/api/:path*");
    expect(config.matcher[1]).toBe("/admin/registrations/export");
    expect(config.matcher[2]).toMatchObject({
      has: [{ type: "header", key: "next-action" }],
    });
  });

  it("does not spend endpoint capacity on ordinary pages or static assets", () => {
    const actionMatcher = config.matcher[2];
    expect(actionMatcher).not.toBeTypeOf("string");
    if (typeof actionMatcher !== "string") {
      expect(actionMatcher.source).toContain("_next/static");
      expect(actionMatcher.source).toContain("_next/image");
      expect(actionMatcher.source).toContain(".*\\.[^/]+$");
    }
  });

  it("returns 429 with retry headers after the shared write ceiling", () => {
    const ip = "198.51.100.77";
    let response: NextResponse | undefined;
    for (let attempt = 0; attempt <= 300; attempt += 1) {
      response = proxy(
        new NextRequest("https://example.test/api/test", {
          method: "POST",
          headers: { "x-forwarded-for": ip },
        }),
      );
    }

    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBeTruthy();
    expect(response?.headers.get("RateLimit-Remaining")).toBe("0");
  });
});
