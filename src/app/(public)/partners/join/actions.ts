"use server";

import { redirect } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/db/server";
import { exec, one } from "@/lib/db/mysql";
import {
  validateVendorApplication,
  normalizeWebsite,
  type VendorApplicationInput,
} from "@/lib/vendor-application";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import {
  vendorApplicationReceivedHtml,
  adminNewVendorApplicationHtml,
  type VendorApplicationSummary,
} from "@/lib/email/templates";

// Annotated on the variable, not just the arrow, so TypeScript treats a call to
// it as terminating the flow (redirect() throws).
const fail: (message: string) => never = (message) =>
  redirect(`/partners/join?error=${encodeURIComponent(message)}`);

export async function submitVendorApplication(formData: FormData) {
  const s = (key: string) => String(formData.get(key) ?? "");

  // Honeypot: a hidden field only a bot fills in. Pretend it worked so the bot
  // has nothing to tune against.
  if (s("company_url").trim()) redirect("/partners/join?submitted=1");

  const input: VendorApplicationInput = {
    businessName: s("businessName").trim(),
    contactName: s("contactName").trim(),
    email: s("email").trim().toLowerCase(),
    phone: s("phone").trim(),
    website: s("website"),
    description: s("description").trim(),
    password: s("password"),
    confirm: s("confirm"),
  };

  const problem = validateVendorApplication(input);
  if (problem) fail(problem);

  const website = normalizeWebsite(input.website);
  if (website === false) fail("That website address doesn't look right.");

  const taken = await one<{ id: string }>(
    `SELECT CAST(id AS CHAR) AS id FROM dtl_vendors WHERE contactEmail = ?`,
    [input.email]
  );
  if (taken) {
    fail("There is already a partner application for that email. Try signing in instead.");
  }

  // Login lives in Supabase Auth; the partner record lives in the shared MySQL
  // DB (dtl_vendors), keyed by the Supabase user id — same split as the
  // admin-created path in /admin/vendors.
  const db = getSupabaseAdmin();
  const { data: created, error: userErr } = await db.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
  });
  if (userErr || !created.user) {
    fail("We could not create that account. The email may already be registered.");
  }
  const userId = created.user.id;

  await db.from("profiles").insert({ user_id: userId, role: "vendor" });
  await exec(
    `INSERT INTO dtl_vendors
       (supabaseUserId, businessName, contactEmail, contactName, phone, website, description, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      userId,
      input.businessName,
      input.email,
      input.contactName,
      input.phone,
      website,
      input.description,
    ]
  );

  const summary: VendorApplicationSummary = {
    businessName: input.businessName,
    contactName: input.contactName,
    email: input.email,
    phone: input.phone,
    website,
    description: input.description,
  };
  await sendEmail(
    input.email,
    "We got your DARE to LOVE partner application",
    vendorApplicationReceivedHtml(summary)
  );
  const notify = adminNotifyEmail();
  if (notify) {
    await sendEmail(
      notify,
      `New partner application: ${input.businessName}`,
      adminNewVendorApplicationHtml(summary)
    );
  }

  redirect("/partners/join?submitted=1");
}
