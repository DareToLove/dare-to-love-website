/**
 * Create a staff account (admin or vendor) with a TEMPORARY password.
 *
 * The account is flagged `must_change_password` in its Supabase auth metadata,
 * so the app forces a new password on first sign-in (see requireRole in
 * src/lib/auth.ts and /admin/change-password). The temp password is only good
 * until then.
 *
 * Usage:
 *   npm run create-user -- <email> [password] [--role admin|vendor]
 *
 *   npm run create-user -- lillian@example.com                 # admin, random temp password
 *   npm run create-user -- coach@example.com Temp1234! --role vendor
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.local or .env.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { randomBytes } from "crypto";

// Minimal .env loader — same precedence as Next.js: .env.local wins over .env
for (const file of [".env.local", ".env"]) {
  const envPath = resolve(process.cwd(), file);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

// --- parse args ---
const args = process.argv.slice(2);
let role: "admin" | "vendor" = "admin";
const positional: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--role") {
    const r = args[++i];
    if (r !== "admin" && r !== "vendor") {
      console.error(`Invalid --role "${r}" (expected admin or vendor)`);
      process.exit(1);
    }
    role = r;
  } else {
    positional.push(args[i]);
  }
}
const email = positional[0];
if (!email || !email.includes("@")) {
  console.error("Usage: npm run create-user -- <email> [password] [--role admin|vendor]");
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

async function main() {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // no confirmation email; they sign in right away
    user_metadata: { must_change_password: true },
  });
  if (error || !data.user) {
    console.error(`Could not create user: ${error?.message ?? "unknown error"}`);
    process.exit(1);
  }

  const { error: pErr } = await db
    .from("profiles")
    .upsert({ user_id: data.user.id, role }, { onConflict: "user_id" });
  if (pErr) {
    console.error(`User created but profile insert failed: ${pErr.message}`);
    process.exit(1);
  }

  console.log("\n✅ Account created");
  console.log(`   email:    ${email}`);
  console.log(`   role:     ${role}`);
  console.log(`   password: ${password}${generated ? "  (temporary — generated)" : "  (temporary)"}`);
  console.log("\nThey sign in at /admin/login and will be required to set a new password on first sign-in.\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
