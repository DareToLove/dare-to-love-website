/**
 * Create a staff account (admin or vendor) with a TEMPORARY password.
 *
 * The account is flagged `must_change_password` in its Supabase auth metadata,
 * so the app forces a new password on first sign-in (see requireRole in
 * src/lib/auth.ts and /admin/change-password). The temp password is only good
 * until then.
 *
 * Usage:
 *   npm run create-user -- <email> [password] [--role admin|vendor|ambassador] [--business-name "Name"]
 *
 *   npm run create-user -- lillian@example.com                 # admin, random temp password
 *   npm run create-user -- coach@example.com Temp1234! --role vendor --business-name "Coach Co."
 *   npm run create-user -- captain@example.com --role ambassador
 *
 * An address that already has an account (a player who signed in by email
 * code, say) is promoted rather than refused: the role is set, the password
 * replaced, and they are asked to change it on first sign-in like anyone else.
 * Ambassadors are named on /admin/ambassadors by address before they have an
 * account, so for them this is the ordinary case, not the exception.
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local or .env.
 */
import { loadScriptEnv } from "./load-env";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "crypto";
import { sexec, scriptMysql } from "./mysql";
import { loginPathFor } from "../src/lib/roles";

loadScriptEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

// --- parse args ---
const args = process.argv.slice(2);
let role: "admin" | "vendor" | "ambassador" = "admin";
let businessName = "";
const positional: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--role") {
    const r = args[++i];
    if (r !== "admin" && r !== "vendor" && r !== "ambassador") {
      console.error(`Invalid --role "${r}" (expected admin, vendor or ambassador)`);
      process.exit(1);
    }
    role = r;
  } else if (args[i] === "--business-name") {
    businessName = args[++i]?.trim() ?? "";
    if (!businessName) {
      console.error("--business-name requires a value");
      process.exit(1);
    }
  } else {
    positional.push(args[i]);
  }
}
const email = positional[0];
if (!email || !email.includes("@")) {
  console.error("Usage: npm run create-user -- <email> [password] [--role admin|vendor|ambassador] [--business-name \"Name\"]");
  process.exit(1);
}
if (role === "vendor" && !businessName) {
  console.error("Vendor accounts require --business-name \"Business name\"");
  process.exit(1);
}

/** Readable, strong-enough temporary password (letters, digits, symbol). */
function tempPassword(): string {
  const raw = randomBytes(12).toString("base64").replace(/[+/=]/g, "");
  return `Dtl-${raw.slice(0, 10)}!`;
}
const password = positional[1] ?? tempPassword();
const generated = positional[1] === undefined;

const db = createClient(url, key, { auth: { persistSession: false } });

/** The existing account on this address, or null. Supabase has no lookup by email. */
async function existingUserId(): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return null;
    const hit = data.users.find((u) => u.email?.toLowerCase() === wanted);
    if (hit) return hit.id;
    if (data.users.length < 1000) return null;
  }
}

async function main() {
  let userId: string;
  let promoted = false;
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // no confirmation email; they sign in right away
    app_metadata: { must_change_password: true },
  });
  if (data.user) {
    userId = data.user.id;
  } else {
    const existing = await existingUserId();
    if (!existing) {
      console.error(`Could not create user: ${error?.message ?? "unknown error"}`);
      process.exit(1);
    }
    const { error: uErr } = await db.auth.admin.updateUserById(existing, {
      password,
      app_metadata: { must_change_password: true },
    });
    if (uErr) {
      console.error(`Could not update existing user: ${uErr.message}`);
      process.exit(1);
    }
    userId = existing;
    promoted = true;
  }

  const { error: pErr } = await db
    .from("profiles")
    .upsert({ user_id: userId, role }, { onConflict: "user_id" });
  if (pErr) {
    console.error(`Profile write failed: ${pErr.message}`);
    if (!promoted) await db.auth.admin.deleteUser(userId);
    process.exit(1);
  }

  if (role === "vendor") {
    // Vendor login stays on Supabase Auth; profile lives in the shared MySQL DB.
    try {
      await sexec(
        `INSERT INTO dtl_vendors (supabaseUserId, businessName, contactEmail) VALUES (?,?,?)`,
        [userId, businessName, email]
      );
    } catch (e) {
      console.error(`Vendor profile insert failed: ${String(e)}`);
      await db.from("profiles").delete().eq("user_id", userId);
      if (!promoted) await db.auth.admin.deleteUser(userId);
      process.exit(1);
    }
    await scriptMysql().end();
  }

  console.log(promoted ? "\n✅ Existing account promoted" : "\n✅ Account created");
  console.log(`   email:    ${email}`);
  console.log(`   role:     ${role}`);
  console.log(`   password: ${password}${generated ? "  (temporary, generated)" : "  (temporary)"}`);
  console.log(`\nThey sign in at ${loginPathFor(role)} and will be required to set a new password on first sign-in.\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
