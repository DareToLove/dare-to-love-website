import { describe, expect, it } from "vitest";
import { ROLES, homePathFor, isRole, loginPathFor } from "./roles";

describe("roles", () => {
  it("knows the four kinds of account", () => {
    expect([...ROLES].sort()).toEqual(["admin", "ambassador", "player", "vendor"]);
  });

  it("recognises a role name and refuses anything else", () => {
    expect(isRole("player")).toBe(true);
    expect(isRole("admin")).toBe(true);
    expect(isRole("vendor")).toBe(true);
    expect(isRole("ambassador")).toBe(true);
    expect(isRole("superuser")).toBe(false);
    expect(isRole("")).toBe(false);
  });
});

describe("loginPathFor", () => {
  it("sends each role to its own door", () => {
    expect(loginPathFor("admin")).toBe("/admin/login");
    expect(loginPathFor("vendor")).toBe("/vendor/login");
    expect(loginPathFor("player")).toBe("/account/login");
    expect(loginPathFor("ambassador")).toBe("/ambassador/login");
  });

  it("never sends a player or a vendor to the staff page", () => {
    // Staff sign-in is unlisted on purpose. Landing a player there would show
    // them a page they are not allowed to use and teach them the URL.
    expect(loginPathFor("player")).not.toBe(loginPathFor("admin"));
    expect(loginPathFor("vendor")).not.toBe(loginPathFor("admin"));
    expect(loginPathFor("ambassador")).not.toBe(loginPathFor("admin"));
  });
});

describe("homePathFor", () => {
  it("sends each role to its own dashboard", () => {
    expect(homePathFor("admin")).toBe("/admin");
    expect(homePathFor("vendor")).toBe("/vendor");
    expect(homePathFor("player")).toBe("/account");
    expect(homePathFor("ambassador")).toBe("/ambassador");
  });
});
