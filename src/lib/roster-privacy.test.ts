import { describe, expect, it } from "vitest";
import {
  attendeeCountLabel,
  hiddenNote,
  publicAttendees,
  publicPlayerName,
} from "./roster-privacy";

describe("publicPlayerName", () => {
  it("is a first name and a last initial, never a full surname", () => {
    // The surname is what makes a player findable by a stranger. The initial is
    // only there so two Janes on the same night can be told apart.
    expect(publicPlayerName("Jane", "Doe")).toBe("Jane D.");
    expect(publicPlayerName("Mike", "Chen")).toBe("Mike C.");
  });

  it("never leaks more of the surname than one letter", () => {
    const shown = publicPlayerName("Jane", "Doe-Fitzgerald");
    expect(shown).toBe("Jane D.");
    expect(shown).not.toContain("oe");
    expect(shown).not.toContain("Fitzgerald");
  });

  it("tidies up the spacing people type", () => {
    expect(publicPlayerName("  Jane  ", " Doe ")).toBe("Jane D.");
    expect(publicPlayerName("Mary Anne", "Smith")).toBe("Mary Anne S.");
  });

  it("uppercases the initial but leaves the first name as the person wrote it", () => {
    // The initial is ours - we made it, so it gets a capital. The first name is
    // theirs: "de Souza" and "kd" are how some people write their own names,
    // and a site that tidies them up is a site that gets them wrong.
    expect(publicPlayerName("jane", "doe")).toBe("jane D.");
    expect(publicPlayerName("Jane", "van der Berg")).toBe("Jane V.");
  });

  it("takes the first letter, not the first character", () => {
    // A leading apostrophe or hyphen would otherwise be rendered as the initial.
    expect(publicPlayerName("Sean", "'O Brien")).toBe("Sean O.");
    expect(publicPlayerName("Ana", "-Silva")).toBe("Ana S.");
  });

  it("keeps a non-Latin initial whole", () => {
    expect(publicPlayerName("Yuki", "Éclair")).toBe("Yuki É.");
    expect(publicPlayerName("Nadia", "Ярёма")).toBe("Nadia Я.");
  });

  it("copes with the half-filled rows the importer left behind", () => {
    expect(publicPlayerName("Jane", "")).toBe("Jane");
    expect(publicPlayerName("", "Doe")).toBe("D.");
    expect(publicPlayerName("", "")).toBe("A player");
    expect(publicPlayerName("  ", "  ")).toBe("A player");
  });

  it("never returns a surname on its own", () => {
    expect(publicPlayerName("", "Doe")).not.toContain("Doe");
  });
});

describe("publicAttendees", () => {
  const row = (first: string, last: string, hidden: 0 | 1 = 0) => ({
    first_name: first,
    last_name: last,
    hidden,
  });

  it("shows the names of everyone who has not opted out", () => {
    const { shown, hiddenCount, total } = publicAttendees([
      row("Jane", "Doe"),
      row("Mike", "Chen"),
    ]);
    expect(shown.map((s) => s.name)).toEqual(["Jane D.", "Mike C."]);
    expect(hiddenCount).toBe(0);
    expect(total).toBe(2);
  });

  it("counts an opted-out player without naming them", () => {
    // Dropping them from the count too would make the opt-out visible as a
    // discrepancy against the spots-left number on the same page.
    const { shown, hiddenCount, total } = publicAttendees([
      row("Jane", "Doe"),
      row("Mike", "Chen", 1),
    ]);
    expect(shown.map((s) => s.name)).toEqual(["Jane D."]);
    expect(JSON.stringify(shown)).not.toContain("Mike");
    expect(hiddenCount).toBe(1);
    expect(total).toBe(2);
  });

  it("accepts the 0/1 MySQL hands back as well as a boolean", () => {
    expect(publicAttendees([{ first_name: "A", last_name: "B", hidden: true }]).hiddenCount).toBe(1);
    expect(publicAttendees([{ first_name: "A", last_name: "B", hidden: 0 }]).hiddenCount).toBe(0);
  });

  it("sorts by what is displayed, not by the surname being withheld", () => {
    const { shown } = publicAttendees([
      row("Zoe", "Adams"),
      row("Adam", "Zeller"),
    ]);
    expect(shown.map((s) => s.name)).toEqual(["Adam Z.", "Zoe A."]);
  });

  it("returns an empty night rather than throwing", () => {
    expect(publicAttendees([])).toEqual({ shown: [], hiddenCount: 0, total: 0 });
  });

  it("carries nothing but the display name out of the row", () => {
    // The shape is the guard: there is no email or phone on a PublicAttendee to
    // render into a page by accident.
    const { shown } = publicAttendees([row("Jane", "Doe")]);
    expect(Object.keys(shown[0])).toEqual(["name"]);
  });
});

describe("attendeeCountLabel", () => {
  it("reads naturally at every size", () => {
    expect(attendeeCountLabel(0)).toBe("Nobody booked yet");
    expect(attendeeCountLabel(1)).toBe("1 playing");
    expect(attendeeCountLabel(7)).toBe("7 playing");
  });
});

describe("hiddenNote", () => {
  it("says nothing when nobody opted out", () => {
    expect(hiddenNote(0)).toBeNull();
  });

  it("accounts for the difference without making it sound furtive", () => {
    expect(hiddenNote(1)).toBe("1 more player is booked but prefers not to be listed.");
    expect(hiddenNote(3)).toBe("3 more players are booked but prefer not to be listed.");
  });
});
