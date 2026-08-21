import { describe, it, expect } from "vitest";
import { memberKey, normalizeEmail, normalizeName, sameMember } from "./member-key";

describe("normalizeEmail", () => {
  it("lowercases and trims, so a capitalised address is the same person", () => {
    expect(normalizeEmail("  Mike.Chen@Gmail.com ")).toBe("mike.chen@gmail.com");
  });
});

describe("normalizeName", () => {
  it("lowercases and trims", () => {
    expect(normalizeName("  Mike Chen ")).toBe("mike chen");
  });
  // Typed twice on two nights, once with a stray double space - one person.
  it("collapses runs of whitespace", () => {
    expect(normalizeName("Mike  Chen")).toBe("mike chen");
    expect(normalizeName("Mike\tChen")).toBe("mike chen");
  });
});

describe("memberKey", () => {
  it("joins the normalized address and name", () => {
    expect(memberKey("Mike.Chen@Gmail.com", "Mike  Chen")).toBe("mike.chen@gmail.com|mike chen");
  });
  // A family shares one address; each person is their own member.
  it("separates two people at the same address", () => {
    expect(memberKey("mchen@gmail.com", "Mike Chen")).not.toBe(
      memberKey("mchen@gmail.com", "Sarah Chen")
    );
  });
});

describe("sameMember", () => {
  it("matches across casing and spacing", () => {
    expect(sameMember({ email: "MCHEN@gmail.com", name: "Mike  Chen" }, {
      email: "mchen@gmail.com",
      name: "mike chen",
    })).toBe(true);
  });
  it("does not match two people at one address", () => {
    expect(sameMember({ email: "mchen@gmail.com", name: "Mike Chen" }, {
      email: "mchen@gmail.com",
      name: "Sarah Chen",
    })).toBe(false);
  });
});
