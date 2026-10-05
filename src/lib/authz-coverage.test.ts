import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { entryPoints, stripComments } from "./authz-coverage";

describe("entryPoints", () => {
  it("sees a guard called directly", () => {
    const src = `
export async function deletePost(formData: FormData) {
  const vendor = await requireVendor();
}`;
    expect(entryPoints(src)).toEqual([{ name: "deletePost", guarded: true }]);
  });

  it("flags an action that checks nobody", () => {
    const src = `
export async function deletePost(formData: FormData) {
  await exec("DELETE FROM dtl_vendor_posts WHERE id = ?", [formData.get("id")]);
}`;
    expect(entryPoints(src)).toEqual([{ name: "deletePost", guarded: false }]);
  });

  it("follows a guard factored into a local helper", () => {
    // The shape src/app/(public)/account/actions.ts uses: one ownedSeat()
    // holding the checks, and several actions calling it.
    const src = `
async function ownedSeat(formData: FormData) {
  const player = await requireRole("player");
}
export async function appointSub(formData: FormData) {
  const seat = await ownedSeat(formData);
}
export async function removeSub(formData: FormData) {
  const seat = await ownedSeat(formData);
}`;
    expect(entryPoints(src)).toEqual([
      { name: "appointSub", guarded: true },
      { name: "removeSub", guarded: true },
    ]);
  });

  it("does not loop forever on helpers that call each other", () => {
    const src = `
function a() { return b(); }
function b() { return a(); }
export async function act() { return a(); }`;
    expect(entryPoints(src)).toEqual([{ name: "act", guarded: false }]);
  });

  it("ignores functions the module keeps to itself", () => {
    const src = `
function helper() { return 1; }
export async function act() { const x = await requireRole("admin"); }`;
    expect(entryPoints(src)).toEqual([{ name: "act", guarded: true }]);
  });

  it("does not count a guard named only in a comment", () => {
    const src = `
/** Callers must have passed requireVendor() before reaching this. */
export async function act(formData: FormData) {
  // requireVendor is deliberately not called here
  await exec("DELETE FROM dtl_vendor_posts WHERE id = ?", [1]);
}`;
    expect(entryPoints(src)).toEqual([{ name: "act", guarded: false }]);
  });
});

describe("stripComments", () => {
  it("removes both comment forms and keeps the code", () => {
    expect(stripComments("a(); // requireRole\n/* requireVendor */ b();")).toContain("a();");
    expect(stripComments("a(); // requireRole\n/* requireVendor */ b();")).not.toContain(
      "requireRole"
    );
    expect(stripComments("a(); // requireRole\n/* requireVendor */ b();")).not.toContain(
      "requireVendor"
    );
  });
});

/**
 * Entry points that answer to anybody, on purpose, with the reason each one is
 * allowed to.
 *
 * This list is the security boundary of the public site written down. Adding to
 * it is a decision about who may reach a row, so it is deliberately tedious:
 * a new line here needs a reason a reviewer can disagree with.
 *
 * Three kinds are legitimate:
 *  - **Sign-in itself.** The whole point is to be reachable by somebody who is
 *    not yet anybody. Throttling stands in for authorization; see below.
 *  - **Forms the public is invited to fill in.** A volunteer offer or a contact
 *    message writes a new row belonging to the sender. Nothing is read back and
 *    no existing row is reachable.
 *  - **Capability tokens.** A sub invite, a consent link. The unguessable token
 *    in the URL is the credential, and the row is found *by* that token, so
 *    possession of the link is the authorization. (The unsubscribe link is not
 *    on this list: its token is a signature the server re-computes, which the
 *    guard list already recognises.)
 *  - **Write-only autosave**, for a form filled in by somebody with no account.
 *
 * What is not legitimate, and is what this test exists to catch: an action that
 * takes a row id from a form and acts on it without asking who is holding the
 * form.
 */
const PUBLIC_ENTRY_POINTS: Record<string, string> = {
  "src/app/(public)/account/actions.ts::sendCode":
    "Sign-in: emails a code to an address nobody has proved they own yet.",
  "src/app/(public)/account/actions.ts::verifyCode":
    "Sign-in: trades that code for a session. The code is the proof.",
  "src/app/(public)/account/actions.ts::signInWithPassword":
    "Sign-in: the password is the proof.",
  "src/app/admin/login/actions.ts::signIn": "Staff sign-in.",
  "src/app/vendor/login/actions.ts::signIn": "Partner sign-in.",
  "src/app/ambassador/login/actions.ts::signIn": "Ambassador sign-in.",

  "src/app/(public)/contact/actions.ts::submitContactInquiry":
    "Public form. Writes one new inquiry; reads nothing back.",
  "src/app/(public)/volunteer/actions.ts::submitVolunteerApplication":
    "Public form. Writes one new application; reads nothing back.",
  "src/app/(public)/partners/join/actions.ts::submitVendorApplication":
    "Public form. Creates the partner's own account and their application row.",
  "src/app/(public)/lessons/actions.ts::submitLessonRequest":
    "Public form. Writes one enquiry; charges nothing and reads nothing back.",
  "src/app/(public)/free-drop-in/actions.ts::requestNewPlayerCodes":
    "Public form. Mints single-use codes tied to the address typed, only for an address and name the club has never registered; reads nothing back but emails the codes to that address.",
  "src/app/(public)/coaches/apply/actions.ts::applyAsCoach":
    "Public form. Writes one unlisted coach row for staff to review; reads nothing back.",
  "src/app/(public)/group-booking/actions.ts::submitGroupBooking":
    "Public form. Writes one enquiry; charges nothing and reads nothing back.",
  "src/app/(public)/shop/actions.ts::buyProduct":
    "Public form. Writes one order and takes its stock; money is collected by Stripe or checked by staff before anything is handed over.",
  "src/app/(public)/shop/actions.ts::submitShopInterest":
    "Public form. Writes one enquiry; charges nothing and reads nothing back.",
  "src/app/(public)/clinic/[id]/actions.ts::submitClinicSignup":
    "Public form. Adds the sender to a clinic list, the way a sheet on a door works.",

  "src/app/(public)/register/[sessionId]/actions.ts::checkDropinCode":
    "Guest registration: a code is checked before anybody has signed in. Private sessions are gated separately, in the registration action.",
  "src/app/(public)/register/[sessionId]/actions.ts::checkPromoCode":
    "Guest registration: as above.",
  "src/app/(public)/register/[sessionId]/actions.ts::holdSeats":
    "Guest registration: holds a seat for a browser that has no account. Capacity, not data, is what it touches.",
  "src/app/(public)/register/[sessionId]/actions.ts::releaseSeats":
    "Guest registration: gives that seat back. Releasing somebody else's hold costs them nothing and frees a spot.",

  "src/app/(public)/sub/[token]/actions.ts::submitSub":
    "Capability token: the sub invite link identifies the seat, and holding it is the authorization.",
  "src/app/(public)/consent/[token]/actions.ts::acceptConsent":
    "Capability token: the consent link identifies the registration it belongs to.",
  "src/app/api/partner-draft/route.ts::POST":
    "Autosave for the partner application, which is filled in by somebody who has no account yet. Write-only: the route never reads a draft back, the key is a client-generated UUID, the password field is never stored, the body is capped, and the table is trimmed. Guessing a key could overwrite a stranger's half-typed form; it cannot read one.",
};

/** Files whose exports the browser can call: server actions and route handlers. */
function callableModules(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      callableModules(full, found);
      continue;
    }
    if (!entry.endsWith(".ts") || entry.endsWith(".test.ts")) continue;
    const source = readFileSync(full, "utf8");
    const isAction = /^\s*"use server";/.test(stripComments(source));
    if (isAction || entry === "route.ts") found.push(full.split(path.sep).join("/"));
  }
  return found;
}

describe("every way into the database asks who is calling", () => {
  const modules = callableModules("src/app");

  it("finds the repo's server actions and route handlers", () => {
    // A broken walk would make the assertion below vacuously true.
    expect(modules.length).toBeGreaterThan(25);
    expect(modules).toContain("src/app/vendor/actions.ts");
    expect(modules).toContain("src/app/api/stripe/webhook/route.ts");
  });

  it("guards every entry point that is not on the public list", () => {
    const unguarded: string[] = [];
    for (const file of modules) {
      const source = readFileSync(file, "utf8");
      for (const entry of entryPoints(source)) {
        const key = `${file}::${entry.name}`;
        if (!entry.guarded && !(key in PUBLIC_ENTRY_POINTS)) unguarded.push(key);
      }
    }

    // MySQL cannot refuse a row to the wrong caller, so this is the only thing
    // standing between a form-supplied id and the row it names. A new name here
    // is either a missing guard or a deliberate public entry point that belongs
    // in PUBLIC_ENTRY_POINTS with its reason.
    expect(unguarded).toEqual([]);
  });

  it("keeps the public list free of names that no longer need to be on it", () => {
    const live = new Set<string>();
    for (const file of modules) {
      for (const entry of entryPoints(readFileSync(file, "utf8"))) {
        if (!entry.guarded) live.add(`${file}::${entry.name}`);
      }
    }
    // An allowance that has stopped being needed - the action was deleted, or
    // it grew a guard - is an allowance nobody will notice granting again.
    expect(Object.keys(PUBLIC_ENTRY_POINTS).filter((k) => !live.has(k))).toEqual([]);
  });
});
