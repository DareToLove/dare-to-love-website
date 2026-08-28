import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * End-to-end coverage of DTL's half of the PKLball+ rewards contract, from a
 * signed webhook body to a code a player can actually spend.
 *
 * The commit that introduced this path shipped labelled "untested", and it is
 * the payoff for every referral and season bonus in
 * docs/handoff/pklballplus-referral-program.md: an endpoint that mints things
 * worth money. So these tests drive the real route handler and the real query
 * layer, and fake only the database underneath them.
 *
 * The fake is a small in-memory MySQL that answers the exact statements this
 * path issues. It is not a general SQL engine and is not trying to be - what it
 * has to reproduce faithfully is the two behaviours the contract leans on: the
 * UNIQUE constraint on `dtl_reward_grants.sourceId`, and the conditional
 * decrement that makes a code use impossible to spend twice.
 */

interface CodeRow {
  id: number;
  code: string;
  kind: "dropin" | "dink_and_dash";
  freeNights: number;
  usesRemaining: number;
  totalUses: number;
  expiresAt: string;
  issuedToEmail: string | null;
  note: string | null;
  active: 0 | 1;
  createdAt: string;
}

interface GrantRow {
  sourceId: string;
  reward: string;
  email: string;
  codeId: number;
  referrals: string | null;
}

interface RedemptionRow {
  id: number;
  codeId: number;
  registrationId: string;
  nightsFree: number;
}

class DuplicateKeyError extends Error {
  code = "ER_DUP_ENTRY";
}

function makeDb() {
  const codes: CodeRow[] = [];
  const grants: GrantRow[] = [];
  const redemptions: RedemptionRow[] = [];
  let nextCodeId = 1;
  let nextRedemptionId = 1;

  /**
   * Runs just before the grant row is inserted, so a test can make another
   * delivery win the race on sourceId. Without a seam like this the losing
   * branch is unreachable from outside.
   */
  const hooks: { beforeGrantInsert?: () => void } = {};

  const query = (sql: string, params: unknown[]) => {
    // COUNT is checked before the plain code lookup: both name
    // `FROM dtl_dropin_codes WHERE code = ?`.
    if (sql.includes("SELECT COUNT(*) AS c FROM dtl_dropin_codes")) {
      const [code] = params as [string];
      return { rows: [{ c: codes.filter((r) => r.code === code).length }] };
    }

    if (sql.includes("FROM dtl_reward_grants g")) {
      const [sourceId] = params as [string];
      const grant = grants.find((g) => g.sourceId === sourceId);
      if (!grant) return { rows: [] };
      const code = codes.find((c) => c.id === grant.codeId)!;
      return {
        rows: [{ code: code.code, free_nights: code.freeNights, expires_at: code.expiresAt }],
      };
    }

    if (sql.includes("issued_to_email") && sql.includes("FROM dtl_dropin_codes WHERE code = ?")) {
      const [code] = params as [string];
      const row = codes.find((r) => r.code === code);
      if (!row) return { rows: [] };
      return {
        rows: [
          {
            id: String(row.id),
            code: row.code,
            kind: row.kind,
            free_nights: row.freeNights,
            uses_remaining: row.usesRemaining,
            total_uses: row.totalUses,
            expires_at: row.expiresAt,
            issued_to_email: row.issuedToEmail,
            note: row.note,
            // MySQL hands TINYINT(1) back as 0/1, and the query layer is the
            // thing that turns it into a boolean - so the fake must not.
            active: row.active,
            created_at: row.createdAt,
          },
        ],
      };
    }

    if (sql.includes("INSERT INTO dtl_dropin_codes")) {
      const [code, kind, freeNights, usesRemaining, totalUses, expiresAt, email, note] =
        params as [string, CodeRow["kind"], number, number, number, string, string, string];
      const row: CodeRow = {
        id: nextCodeId++,
        code,
        kind,
        freeNights,
        usesRemaining,
        totalUses,
        expiresAt,
        issuedToEmail: email,
        note,
        active: 1,
        createdAt: "2026-09-15 12:00:00",
      };
      codes.push(row);
      return { rows: { insertId: row.id, affectedRows: 1 } };
    }

    if (sql.includes("INSERT INTO dtl_reward_grants")) {
      hooks.beforeGrantInsert?.();
      const [sourceId, reward, email, codeId, referrals] = params as [
        string,
        string,
        string,
        number,
        string | null,
      ];
      // The UNIQUE constraint that makes a redelivery idempotent.
      if (grants.some((g) => g.sourceId === sourceId)) {
        throw new DuplicateKeyError("Duplicate entry for key sourceId");
      }
      grants.push({ sourceId, reward, email, codeId, referrals });
      return { rows: { insertId: grants.length, affectedRows: 1 } };
    }

    if (sql.includes("DELETE FROM dtl_dropin_codes")) {
      const [id] = params as [number];
      const i = codes.findIndex((c) => c.id === Number(id));
      if (i === -1) return { rows: { insertId: 0, affectedRows: 0 } };
      codes.splice(i, 1);
      return { rows: { insertId: 0, affectedRows: 1 } };
    }

    if (sql.includes("UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining - 1")) {
      const [id] = params as [string];
      const row = codes.find((c) => c.id === Number(id));
      // Reproduces the WHERE clause exactly: the guard is the whole point.
      if (!row || row.usesRemaining < 1 || row.active !== 1) {
        return { rows: { insertId: 0, affectedRows: 0 } };
      }
      row.usesRemaining -= 1;
      return { rows: { insertId: 0, affectedRows: 1 } };
    }

    if (sql.includes("UPDATE dtl_dropin_codes SET usesRemaining = usesRemaining + 1")) {
      const [id] = params as [string];
      const row = codes.find((c) => c.id === Number(id));
      if (row) row.usesRemaining += 1;
      return { rows: { insertId: 0, affectedRows: row ? 1 : 0 } };
    }

    if (sql.includes("INSERT INTO dtl_dropin_code_redemptions")) {
      const [codeId, registrationId, nightsFree] = params as [string, string, number];
      redemptions.push({
        id: nextRedemptionId++,
        codeId: Number(codeId),
        registrationId,
        nightsFree,
      });
      return { rows: { insertId: nextRedemptionId - 1, affectedRows: 1 } };
    }

    throw new Error(`fake db: no handler for SQL:\n${sql}`);
  };

  return {
    codes,
    grants,
    redemptions,
    hooks,
    q: vi.fn(async (sql: string, params: unknown[] = []) => query(sql, params).rows),
    one: vi.fn(async (sql: string, params: unknown[] = []) => {
      const rows = query(sql, params).rows as unknown[];
      return rows[0] ?? null;
    }),
    exec: vi.fn(async (sql: string, params: unknown[] = []) => query(sql, params).rows),
  };
}

const db = vi.hoisted(() => ({ impl: null as ReturnType<typeof makeDb> | null }));
const mail = vi.hoisted(() => ({ send: vi.fn() }));
const security = vi.hoisted(() => ({ record: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/mysql", () => ({
  q: (sql: string, params?: unknown[]) => db.impl!.q(sql, params),
  one: (sql: string, params?: unknown[]) => db.impl!.one(sql, params),
  exec: (sql: string, params?: unknown[]) => db.impl!.exec(sql, params),
}));
vi.mock("@/lib/email/send", () => ({
  sendEmail: (...args: unknown[]) => mail.send(...args),
  adminNotifyEmail: () => null,
}));
vi.mock("@/lib/queries/security-events", () => ({
  recordSecurityEvent: (...args: unknown[]) => security.record(...args),
}));

import { POST } from "./route";
import { REWARD_VALID_DAYS, signBody } from "@/lib/rewards";
import { addDays, todayToronto } from "@/lib/dates";
import { recordRedemption, reserveCodeUse, resolveDropinCode } from "@/lib/queries/dropin-codes";

const SECRET = "shared-with-pklball-plus";
const EARNER = "jane.doe@example.com";

/** A grant body as PKLball+ sends it, fresh by default. */
function body(over: Record<string, unknown> = {}) {
  return JSON.stringify({
    event: "reward.earned",
    id: "pkl_rwd_01J8ABC",
    reward: "season_bonus",
    email: EARNER,
    firstName: "Jane",
    earnedAt: new Date().toISOString(),
    ...over,
  });
}

/** Posts a raw body, signed with `secret` unless a signature is forced. */
async function post(raw: string, opts: { signature?: string; secret?: string } = {}) {
  const signature = opts.signature ?? signBody(raw, opts.secret ?? SECRET);
  const req = new NextRequest("https://daretolovesports.ca/api/rewards/grant", {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json", "x-pkl-signature": signature },
  });
  const res = await POST(req);
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

beforeEach(() => {
  db.impl = makeDb();
  mail.send.mockReset();
  security.record.mockReset();
  vi.stubEnv("PKL_WEBHOOK_SECRET", SECRET);
});

describe("a signed grant mints a code", () => {
  it("returns a PKL- code bound to the earner and worth the reward's nights", async () => {
    const { status, json } = await post(body());

    expect(status).toBe(200);
    expect(json.code).toMatch(/^PKL-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
    expect(json.freeNights).toBe(3);
    expect(json.expiresAt).toBe(addDays(todayToronto(), REWARD_VALID_DAYS));

    expect(db.impl!.codes).toHaveLength(1);
    const minted = db.impl!.codes[0];
    expect(minted.code).toBe(json.code);
    expect(minted.kind).toBe("dropin");
    expect(minted.freeNights).toBe(3);
    // Single use, and bound to the address that earned it, so a code forwarded
    // to a friend is refused at booking.
    expect(minted.usesRemaining).toBe(1);
    expect(minted.totalUses).toBe(1);
    expect(minted.issuedToEmail).toBe(EARNER);
    expect(minted.active).toBe(1);
  });

  it("records the grant against PKLball+'s own event id, with the referrals for audit", async () => {
    const referrals = ["a@x.test", "b@x.test", "c@x.test", "d@x.test", "e@x.test"];
    await post(body({ id: "pkl_rwd_REF", reward: "referral_tournament", referrals }));

    expect(db.impl!.grants).toHaveLength(1);
    const grant = db.impl!.grants[0];
    expect(grant.sourceId).toBe("pkl_rwd_REF");
    expect(grant.reward).toBe("referral_tournament");
    expect(JSON.parse(grant.referrals!)).toEqual(referrals);
  });

  it("mints a Dink & Dash voucher, not an open-play night, for the tournament reward", async () => {
    await post(body({ id: "pkl_rwd_T", reward: "referral_tournament" }));
    expect(db.impl!.codes[0].kind).toBe("dink_and_dash");
  });

  it.each([
    ["season_dink_dash", "full-season"],
    ["winter_dink_dash", "winter session"],
  ])("mints a %s entry and says which registration earned it", async (reward, saysWhich) => {
    // The two entries the club's rules owe alongside the bonus drop-in nights.
    const { status, json } = await post(body({ id: `pkl_rwd_${reward}`, reward }));

    expect(status).toBe(200);
    expect(json.freeNights).toBe(1);
    expect(db.impl!.codes).toHaveLength(1);
    expect(db.impl!.codes[0].kind).toBe("dink_and_dash");
    expect(db.impl!.codes[0].issuedToEmail).toBe(EARNER);
    expect(db.impl!.grants[0].reward).toBe(reward);

    // A player can hold more than one voucher at once, so the email has to say
    // which one this is.
    const [, subject, html] = mail.send.mock.calls[0] as [string, string, string];
    expect(subject).toContain("Dink & Dash");
    expect(subject).toContain(saysWhich);
    expect(html).toContain(json.code as string);
  });

  it("emails the player their code", async () => {
    const { json } = await post(body());
    expect(mail.send).toHaveBeenCalledTimes(1);
    const [to, subject, html] = mail.send.mock.calls[0] as [string, string, string];
    expect(to).toBe(EARNER);
    expect(subject).toContain("3 bonus drop-in nights");
    expect(html).toContain(json.code as string);
  });

  it("lowercases and trims the address so the code binds to one member", async () => {
    await post(body({ email: "  Jane.Doe@Example.COM  " }));
    expect(db.impl!.codes[0].issuedToEmail).toBe(EARNER);
  });
});

describe("a redelivered grant is idempotent", () => {
  it("returns the code already issued and does not mint a second", async () => {
    const first = await post(body());
    // A retry carries the same id but is re-signed with a fresh timestamp,
    // which is exactly what PKLball+'s backoff does after a timeout.
    const second = await post(body());

    expect(second.status).toBe(200);
    expect(second.json.code).toBe(first.json.code);
    expect(second.json.freeNights).toBe(first.json.freeNights);
    expect(second.json.expiresAt).toBe(first.json.expiresAt);

    expect(db.impl!.codes).toHaveLength(1);
    expect(db.impl!.grants).toHaveLength(1);
  });

  it("does not email the player twice", async () => {
    await post(body());
    await post(body());
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it("keeps one code when two deliveries race on the same id", async () => {
    // The loser's INSERT trips the UNIQUE constraint on sourceId. It must drop
    // the code it just minted and hand back the winner's, or the player ends up
    // holding two codes for one reward.
    let raced = false;
    db.impl!.hooks.beforeGrantInsert = () => {
      if (raced) return;
      raced = true;
      db.impl!.codes.push({
        id: 999,
        code: "PKL-WINNER",
        kind: "dropin",
        freeNights: 3,
        usesRemaining: 1,
        totalUses: 1,
        expiresAt: addDays(todayToronto(), REWARD_VALID_DAYS),
        issuedToEmail: EARNER,
        note: "PKLball+ season_bonus",
        active: 1,
        createdAt: "2026-09-15 12:00:00",
      });
      db.impl!.grants.push({
        sourceId: "pkl_rwd_01J8ABC",
        reward: "season_bonus",
        email: EARNER,
        codeId: 999,
        referrals: null,
      });
    };

    const { status, json } = await post(body());

    expect(status).toBe(200);
    expect(json.code).toBe("PKL-WINNER");
    expect(db.impl!.codes).toHaveLength(1);
    expect(db.impl!.grants).toHaveLength(1);
    // The loser lost the race, so nothing new was granted and nothing is mailed.
    expect(mail.send).not.toHaveBeenCalled();
  });
});

describe("rewards do not displace one another", () => {
  it("gives a player who earns a season entry AND a referral voucher two distinct codes", async () => {
    // The reason season_dink_dash exists rather than reusing referral_tournament.
    // Reusing it would put both grants in one (subject, reward) ledger slot on
    // the PKLball+ side, and this player would end up holding one code for two
    // things they earned.
    const season = await post(body({ id: "pkl_rwd_SEASON_DD", reward: "season_dink_dash" }));
    const referral = await post(body({ id: "pkl_rwd_REFERRAL_DD", reward: "referral_tournament" }));

    expect(season.status).toBe(200);
    expect(referral.status).toBe(200);
    expect(season.json.code).not.toBe(referral.json.code);

    expect(db.impl!.codes).toHaveLength(2);
    expect(db.impl!.grants).toHaveLength(2);
    expect(db.impl!.grants.map((g) => g.reward).sort()).toEqual([
      "referral_tournament",
      "season_dink_dash",
    ]);
    // Both still spendable: neither grant took the other's use.
    expect(db.impl!.codes.every((c) => c.usesRemaining === 1)).toBe(true);
    expect(mail.send).toHaveBeenCalledTimes(2);
  });

  it("keeps all six kinds apart for one player", async () => {
    for (const reward of [
      "season_bonus",
      "winter_bonus",
      "referral_dropin",
      "referral_tournament",
      "season_dink_dash",
      "winter_dink_dash",
    ]) {
      const res = await post(body({ id: `pkl_rwd_${reward}`, reward }));
      expect(res.status).toBe(200);
    }

    expect(db.impl!.codes).toHaveLength(6);
    expect(new Set(db.impl!.codes.map((c) => c.code)).size).toBe(6);
    // Three tournament entries, three drop-in codes - the kinds do not bleed.
    expect(db.impl!.codes.filter((c) => c.kind === "dink_and_dash")).toHaveLength(3);
    expect(db.impl!.codes.filter((c) => c.kind === "dropin")).toHaveLength(3);
  });

  it("is still idempotent per kind, so a redelivered season entry mints nothing new", async () => {
    const first = await post(body({ id: "pkl_rwd_SEASON_DD", reward: "season_dink_dash" }));
    const retry = await post(body({ id: "pkl_rwd_SEASON_DD", reward: "season_dink_dash" }));

    expect(retry.json.code).toBe(first.json.code);
    expect(db.impl!.codes).toHaveLength(1);
    expect(mail.send).toHaveBeenCalledTimes(1);
  });
});

describe("a stale body is rejected", () => {
  it("refuses a request captured and replayed later", async () => {
    const stale = body({ earnedAt: new Date(Date.now() - 10 * 60_000).toISOString() });
    const { status, json } = await post(stale);

    expect(status).toBe(400);
    expect(json.error).toBe("stale request");
    expect(db.impl!.codes).toHaveLength(0);
    expect(mail.send).not.toHaveBeenCalled();
  });

  it("refuses a body from a clock running far ahead", async () => {
    const ahead = body({ earnedAt: new Date(Date.now() + 10 * 60_000).toISOString() });
    expect((await post(ahead)).status).toBe(400);
    expect(db.impl!.codes).toHaveLength(0);
  });

  it("still accepts one signed a couple of minutes ago, inside the window", async () => {
    const recent = body({ earnedAt: new Date(Date.now() - 2 * 60_000).toISOString() });
    expect((await post(recent)).status).toBe(200);
    expect(db.impl!.codes).toHaveLength(1);
  });
});

describe("a bad signature is rejected", () => {
  it("answers 401 with no detail, mints nothing, and leaves a durable record", async () => {
    const { status, json } = await post(body(), { secret: "not-the-shared-secret" });

    expect(status).toBe(401);
    expect(json).toEqual({ error: "unauthorized" });
    expect(db.impl!.codes).toHaveLength(0);
    expect(mail.send).not.toHaveBeenCalled();
    expect(security.record).toHaveBeenCalledWith(
      "webhook.bad_signature",
      expect.objectContaining({ detail: "pklball+ reward grant" })
    );
  });

  it("refuses a body altered after it was signed", async () => {
    const raw = body();
    const signature = signBody(raw, SECRET);
    // Same signature, a different reward: the classic upgrade attempt.
    const tampered = raw.replace("season_bonus", "referral_tournament");
    expect((await post(tampered, { signature })).status).toBe(401);
    expect(db.impl!.codes).toHaveLength(0);
  });

  it("refuses an unsigned request", async () => {
    expect((await post(body(), { signature: "" })).status).toBe(401);
    expect((await post(body(), { signature: "not-hex" })).status).toBe(401);
    expect(db.impl!.codes).toHaveLength(0);
  });

  it("refuses everything when the shared secret is not configured", async () => {
    // 503, not 401: nothing is wrong with the caller, and PKLball+ should retry
    // once someone sets PKL_WEBHOOK_SECRET.
    vi.stubEnv("PKL_WEBHOOK_SECRET", "");
    expect((await post(body())).status).toBe(503);
    expect(db.impl!.codes).toHaveLength(0);
  });
});

describe("a malformed grant is rejected without minting", () => {
  it.each([
    ["no id", { id: "" }],
    ["an unknown reward", { reward: "free_car" }],
    ["an unusable email", { email: "not-an-address" }],
    ["no earnedAt", { earnedAt: "" }],
  ])("refuses %s", async (_label, over) => {
    expect((await post(body(over))).status).toBe(400);
    expect(db.impl!.codes).toHaveLength(0);
  });

  it("refuses a body that is not JSON at all", async () => {
    const { status, json } = await post("not json");
    expect(status).toBe(400);
    expect(json.error).toBe("invalid json");
  });
});

describe("the minted code can then be redeemed", () => {
  it("resolves for the earner, burns its one use, and cannot be spent twice", async () => {
    const { json } = await post(body());
    const code = json.code as string;
    const today = todayToronto();

    const resolved = await resolveDropinCode(code, today, EARNER);
    expect(resolved.ok).toBe(true);
    if (!resolved.ok) return;
    expect(resolved.code.free_nights).toBe(3);
    expect(resolved.code.kind).toBe("dropin");

    expect(await reserveCodeUse(resolved.code.id)).toBe(true);
    await recordRedemption(resolved.code.id, "reg-1", resolved.code.free_nights);

    expect(db.impl!.redemptions).toEqual([
      { id: 1, codeId: Number(resolved.code.id), registrationId: "reg-1", nightsFree: 3 },
    ]);
    expect(db.impl!.codes[0].usesRemaining).toBe(0);

    // The second attempt is the one that matters: two people racing on the last
    // use must not both win it.
    expect(await reserveCodeUse(resolved.code.id)).toBe(false);
    const after = await resolveDropinCode(code, today, EARNER);
    expect(after.ok).toBe(false);
    if (!after.ok) expect(after.error).toBe("That code has been fully used.");
  });

  it("refuses a code forwarded to somebody else", async () => {
    const { json } = await post(body());
    const result = await resolveDropinCode(json.code as string, todayToronto(), "friend@x.test");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("That code was sent to a different email address.");
  });

  it("refuses it after it expires", async () => {
    const { json } = await post(body());
    const dayAfter = addDays(addDays(todayToronto(), REWARD_VALID_DAYS), 1);
    const result = await resolveDropinCode(json.code as string, dayAfter, EARNER);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("That code has expired.");
  });

  it("is good right up to its expiry date", async () => {
    const { json } = await post(body());
    const lastDay = addDays(todayToronto(), REWARD_VALID_DAYS);
    expect((await resolveDropinCode(json.code as string, lastDay, EARNER)).ok).toBe(true);
  });

  it("refuses a code staff have switched off", async () => {
    const { json } = await post(body());
    db.impl!.codes[0].active = 0;
    const result = await resolveDropinCode(json.code as string, todayToronto(), EARNER);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("That code is no longer active.");
    // And the kill switch has to hold at the atomic reserve too, not only in
    // the friendly message above.
    expect(await reserveCodeUse(String(db.impl!.codes[0].id))).toBe(false);
  });
});
