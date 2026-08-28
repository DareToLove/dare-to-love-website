import { describe, expect, it } from "vitest";
import { authenticationMethodsAllowRole, hasPasswordAuthentication } from "./auth-method";

describe("hasPasswordAuthentication", () => {
  it("accepts the current Supabase AMR object shape", () => {
    expect(hasPasswordAuthentication([{ method: "password", timestamp: 1 }])).toBe(true);
  });

  it("accepts the legacy string shape", () => {
    expect(hasPasswordAuthentication(["password"])).toBe(true);
  });

  it("rejects OTP-only and malformed sessions", () => {
    expect(hasPasswordAuthentication([{ method: "otp", timestamp: 1 }])).toBe(false);
    expect(hasPasswordAuthentication([null, {}, "otp"])).toBe(false);
  });
});

describe("authenticationMethodsAllowRole", () => {
  it("allows player email codes", () => {
    expect(authenticationMethodsAllowRole("player", [{ method: "otp" }])).toBe(true);
  });

  it("requires a password for both privileged roles", () => {
    expect(authenticationMethodsAllowRole("admin", [{ method: "otp" }])).toBe(false);
    expect(authenticationMethodsAllowRole("vendor", [{ method: "otp" }])).toBe(false);
    expect(authenticationMethodsAllowRole("admin", [{ method: "password" }])).toBe(true);
    expect(authenticationMethodsAllowRole("vendor", ["password"])).toBe(true);
  });
});
