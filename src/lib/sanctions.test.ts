import { describe, expect, it } from "vitest";
import {
  activeSanction,
  isActive,
  registrationBlock,
  sanctionInputError,
  type Sanction,
} from "./sanctions";

let seq = 0;
const sanction = (over: Partial<Sanction> = {}): Sanction => {
  seq += 1;
  return {
    id: String(seq),
    member_email: "player@example.com",
    member_name: "jane doe",
    level: "warning",
    reason: "Repeatedly no-showed a booked night.",
    author_email: "staff@example.com",
    created_at: `2026-09-0${seq}T10:00:00Z`,
    lifted_at: null,
    lifted_by: null,
    ...over,
  };
};

describe("isActive", () => {
  it("is active until it is lifted", () => {
    expect(isActive(sanction())).toBe(true);
    expect(isActive(sanction({ lifted_at: "2026-09-20T10:00:00Z" }))).toBe(false);
  });
});

describe("activeSanction", () => {
  it("is null when there is nothing on file", () => {
    expect(activeSanction([])).toBeNull();
  });

  it("ignores a sanction that has been lifted", () => {
    expect(activeSanction([sanction({ lifted_at: "2026-09-20T10:00:00Z" })])).toBeNull();
  });

  it("lets a ban outrank a warning even when the warning is newer", () => {
    // The question is whether they may book; one live ban answers it.
    const ban = sanction({ level: "banned", created_at: "2026-09-01T10:00:00Z" });
    const warning = sanction({ level: "warning", created_at: "2026-09-15T10:00:00Z" });

    expect(activeSanction([warning, ban])?.level).toBe("banned");
  });

  it("takes the newest of two at the same level, whose reason is current", () => {
    const older = sanction({ created_at: "2026-09-01T10:00:00Z", reason: "Old reason." });
    const newer = sanction({ created_at: "2026-09-15T10:00:00Z", reason: "Current reason." });

    expect(activeSanction([older, newer])?.reason).toBe("Current reason.");
  });
});

describe("registrationBlock", () => {
  it("lets an unsanctioned member book", () => {
    expect(registrationBlock([])).toBeNull();
  });

  it("lets a warned member book - a warning is for staff, not a barrier", () => {
    expect(registrationBlock([sanction({ level: "warning" })])).toBeNull();
  });

  it("refuses a banned member and points them at a person", () => {
    const message = registrationBlock([sanction({ level: "banned" })]);

    expect(message).toContain("contact the club");
    expect(message).toContain("daretolovesportsclub@yahoo.com");
  });

  it("never repeats the staff reason back to the member", () => {
    const message = registrationBlock([
      sanction({ level: "banned", reason: "Abusive towards another player." }),
    ]);

    expect(message).not.toContain("Abusive");
  });

  it("lets a lifted ban book again", () => {
    expect(
      registrationBlock([sanction({ level: "banned", lifted_at: "2026-09-20T10:00:00Z" })])
    ).toBeNull();
  });

  it("never blocks a booking staff are entering themselves", () => {
    // The club must be able to put somebody on a court deliberately. Lifting a
    // ban to take one booking and remembering to restore it is how a ban ends
    // up quietly applying to nobody.
    expect(
      registrationBlock([sanction({ level: "banned" })], { staffEntry: true })
    ).toBeNull();
  });
});

describe("sanctionInputError", () => {
  it("accepts a warning with a real reason", () => {
    expect(sanctionInputError("warning", "Repeatedly no-showed a booked night.")).toBeNull();
  });

  it("refuses a sanction with no reason", () => {
    expect(sanctionInputError("banned", "   ")).toMatch(/Say why/);
  });

  it("refuses a one-word reason", () => {
    expect(sanctionInputError("banned", "rude")).toMatch(/more detail/);
  });

  it("refuses a level that is not one of ours", () => {
    expect(sanctionInputError("deleted", "A perfectly good reason here.")).toMatch(
      /warning or a ban/
    );
  });
});
