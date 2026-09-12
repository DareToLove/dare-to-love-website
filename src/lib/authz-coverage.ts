/**
 * Who is allowed to touch a row, checked at build time.
 *
 * The club's data lives in MySQL, which has no row-level security: there is no
 * `ENABLE ROW LEVEL SECURITY`, no policies, and no way for the database to
 * refuse a row to the wrong person. Every query runs as the same Aiven
 * superuser. Authorization is therefore entirely in application code - which
 * works exactly until one server action forgets, and then that action is an
 * unauthenticated read or write of whatever it touches.
 *
 * This module is the check that catches the forgetting. It reads a module's
 * source and reports, for each thing the browser can call, whether the call
 * reaches an authorization guard. `authz-coverage.test.ts` runs it over every
 * server action and route handler in the repo and fails the build on a gap,
 * the same way `sql-tables.test.ts` fails it when a query names one of
 * PKLball+'s tables.
 *
 * It reads text, so it proves reachability, not correctness: it can see that
 * `requireVendor()` is called and cannot see whether the `vendorId` it returns
 * is then used in the WHERE clause. A guard that is called and ignored still
 * passes here. What it rules out is the whole category of endpoint that asks
 * nobody anything, which is the one that turns a missing line into a breach.
 */

/**
 * The calls that establish who is asking, or that prove the request came from
 * somewhere trusted.
 *
 * Three kinds, all of them answering "on whose authority":
 *  - session guards, which redirect when the signed-in user is not allowed;
 *  - signature checks, where the caller is a machine (Stripe, Vercel cron) and
 *    the proof is cryptographic rather than a cookie;
 *  - capability tokens, where the URL itself is the credential - a private
 *    group's `?k=`, an unsubscribe link, a sub invite.
 */
export const AUTHZ_GUARDS = [
  "requireRole",
  "requireVendor",
  "requireAmbassador",
  "requireAmbassadorFor",
  "currentUser",
  "currentPlayer",
  "CRON_SECRET",
  "constructEvent",
  "verifySignature",
  "REWARDS_SECRET",
  "unsubscribeSignatureValid",
  "isGateToken",
  "verdictForVisitor",
  // The attendance QR's `?k=`: refuses any token that is not the court's own.
  "courtForCheckin",
  "timingSafeEqual",
] as const;

/** One thing the browser can call, and whether anything checks who is calling. */
export interface EntryPoint {
  name: string;
  /** True when the function, or a helper it calls in the same file, guards. */
  guarded: boolean;
}

const FUNCTION_LINE = /^(export\s+)?(?:async\s+)?function\s+(\w+)/;

/**
 * The functions declared in a module, in source order, with their bodies.
 *
 * Bodies are cut at the next top-level `function`, which is crude and correct
 * for this codebase: every action and route handler in it is a declaration at
 * the top level of its file, never an arrow assigned to a const, and never
 * nested. A file that stops being written that way fails the "declares
 * something" assertion in the test rather than silently passing.
 */
function declarations(source: string): { name: string; body: string; exported: boolean }[] {
  const lines = source.split("\n");
  const starts: { line: number; name: string; exported: boolean }[] = [];
  lines.forEach((line, i) => {
    const m = FUNCTION_LINE.exec(line);
    if (m) starts.push({ line: i, name: m[2], exported: Boolean(m[1]) });
  });
  return starts.map((s, i) => ({
    name: s.name,
    exported: s.exported,
    body: lines.slice(s.line, i + 1 < starts.length ? starts[i + 1].line : lines.length).join("\n"),
  }));
}

/** Whether a body names a guard, ignoring the ones inside comments. */
function callsGuard(body: string): boolean {
  const code = stripComments(body);
  return AUTHZ_GUARDS.some((g) => new RegExp(`\\b${g}\\b`).test(code));
}

/**
 * Comments are stripped before anything is matched.
 *
 * This file is read by a codebase that explains itself at length, and half the
 * modules here discuss `requireVendor` in prose above the function that does
 * not call it. Counting that as a guard would make the check congratulate the
 * comment rather than the code.
 */
export function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/**
 * Every exported function in a module, and whether authorization is reachable
 * from it.
 *
 * One hop through local helpers, repeatedly: `appointSub` calls `ownedSeat`,
 * and `ownedSeat` is where `requireRole("player")` lives. Following that is the
 * difference between a useful check and one that flags every action whose guard
 * has been factored out - which is the codebase's own preferred shape, since a
 * guard written once is a guard that cannot be half-written twice.
 */
export function entryPoints(source: string): EntryPoint[] {
  const decls = declarations(source);
  const byName = new Map(decls.map((d) => [d.name, d]));

  const reaches = (name: string, seen: Set<string>): boolean => {
    if (seen.has(name)) return false;
    seen.add(name);
    const decl = byName.get(name);
    if (!decl) return false;
    if (callsGuard(decl.body)) return true;
    const code = stripComments(decl.body);
    for (const other of byName.keys()) {
      if (other === name) continue;
      if (new RegExp(`\\b${other}\\s*\\(`).test(code) && reaches(other, seen)) return true;
    }
    return false;
  };

  return decls
    .filter((d) => d.exported)
    .map((d) => ({ name: d.name, guarded: reaches(d.name, new Set()) }));
}
