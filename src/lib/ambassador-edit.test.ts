import { describe, expect, it } from "vitest";
import { planAmbassadorEdit } from "./ambassador-edit";

/**
 * The edit is planned here rather than in the action because the interesting
 * part is not the two queries - it is deciding which of them to run, and when
 * to run neither.
 */
describe("planAmbassadorEdit", () => {
  it("renames when the address is unchanged", () => {
    // addAmbassador upserts on (session, email), so one insert both keeps the
    // row and writes the new name. Nothing is deleted.
    expect(
      planAmbassadorEdit({
        oldEmail: "mike@club.ca",
        newEmail: "mike@club.ca",
        name: "Mike Chen",
        assigned: ["mike@club.ca"],
      })
    ).toEqual({ kind: "rename" });
  });

  it("treats a change of case as the same address", () => {
    // MySQL's collation and normalizeEmail both fold case, so "Mike@Club.ca"
    // would delete the row it was meant to keep if this were read as a move.
    expect(
      planAmbassadorEdit({
        oldEmail: "mike@club.ca",
        newEmail: "Mike@Club.CA",
        name: "Mike Chen",
        assigned: ["mike@club.ca"],
      })
    ).toEqual({ kind: "rename" });
  });

  it("ignores whitespace around the address", () => {
    expect(
      planAmbassadorEdit({
        oldEmail: "mike@club.ca",
        newEmail: "  mike@club.ca  ",
        name: "Mike Chen",
        assigned: ["mike@club.ca"],
      })
    ).toEqual({ kind: "rename" });
  });

  it("moves when the address changed and the new one is free", () => {
    expect(
      planAmbassadorEdit({
        oldEmail: "mike@club.ca",
        newEmail: "m.chen@club.ca",
        name: "Mike Chen",
        assigned: ["mike@club.ca", "dee@club.ca"],
      })
    ).toEqual({ kind: "move" });
  });

  it("does not read the row being edited as a collision", () => {
    // `assigned` is every address on the court, which always includes the one
    // this edit started from.
    const plan = planAmbassadorEdit({
      oldEmail: "mike@club.ca",
      newEmail: "new@club.ca",
      name: "Mike Chen",
      assigned: ["dee@club.ca", "mike@club.ca"],
    });
    expect(plan.kind).toBe("move");
  });

  it("refuses to move onto somebody already on this court", () => {
    // The insert would upsert onto Dee's row and the delete would then take
    // Mike's away: two ambassadors in, one out, and no error anywhere.
    const plan = planAmbassadorEdit({
      oldEmail: "mike@club.ca",
      newEmail: "dee@club.ca",
      name: "Mike Chen",
      assigned: ["mike@club.ca", "dee@club.ca"],
    });
    expect(plan.kind).toBe("refused");
    expect(plan).toMatchObject({ reason: expect.stringContaining("dee@club.ca") });
  });

  it("compares the collision on the normalized address", () => {
    const plan = planAmbassadorEdit({
      oldEmail: "mike@club.ca",
      newEmail: " DEE@Club.ca ",
      name: "Mike Chen",
      assigned: ["mike@club.ca", "dee@club.ca"],
    });
    expect(plan.kind).toBe("refused");
  });

  it("refuses an empty address", () => {
    // Left blank, or wiped by somebody clearing the field. Saving it would
    // delete the assignment through a control labelled Save.
    for (const newEmail of ["", "   "]) {
      const plan = planAmbassadorEdit({
        oldEmail: "mike@club.ca",
        newEmail,
        name: "Mike Chen",
        assigned: ["mike@club.ca"],
      });
      expect(plan.kind).toBe("refused");
      expect(plan).toMatchObject({ reason: expect.stringMatching(/email address/i) });
    }
  });

  it("refuses a malformed address", () => {
    for (const newEmail of ["mike", "mike@club", "mike club.ca", "@club.ca"]) {
      expect(
        planAmbassadorEdit({
          oldEmail: "mike@club.ca",
          newEmail,
          name: "Mike Chen",
          assigned: ["mike@club.ca"],
        }).kind
      ).toBe("refused");
    }
  });

  it("plans an edit for a row that is not on the list yet", () => {
    // Nothing here reads the old address out of `assigned`, so a stale page
    // whose row has since been removed still plans a sane write.
    expect(
      planAmbassadorEdit({
        oldEmail: "gone@club.ca",
        newEmail: "back@club.ca",
        name: "Back Again",
        assigned: [],
      })
    ).toEqual({ kind: "move" });
  });
});
