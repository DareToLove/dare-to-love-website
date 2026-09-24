"use server";

import { TURNSTILE_ERROR, verifyHuman } from "@/lib/turnstile";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { headers } from "next/headers";
import { clientIp, retryMessage } from "@/lib/rate-limit";
import { hitPublicFormRateLimit } from "@/lib/queries/rate-limit";
import { getSupabaseAdmin } from "@/lib/db/server";
import { exec, one } from "@/lib/db/mysql";
import {
  validateVendorApplication,
  normalizeWebsite,
  normalizeBusinessNumber,
  resolveServiceType,
  type VendorApplicationInput,
} from "@/lib/vendor-application";
import { isDraftKey } from "@/lib/application-drafts";
import { deleteDraft } from "@/lib/queries/application-drafts";
import { sendEmail, adminNotifyEmail } from "@/lib/email/send";
import { looksLikeBotSubmission } from "@/lib/form-spam";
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
    serviceType: s("serviceType"),
    serviceTypeOther: s("serviceTypeOther"),
    contactName: s("contactName").trim(),
    email: s("email").trim().toLowerCase(),
    phone: s("phone").trim(),
    website: s("website"),
    address: s("address").trim(),
    serviceArea: s("serviceArea").trim(),
    businessNumber: s("businessNumber"),
    description: s("description").trim(),
    password: s("password"),
    confirm: s("confirm"),
  };

  if (looksLikeBotSubmission(input.contactName, [input.description, input.serviceArea]))
    redirect("/partners/join?submitted=1");

  // Real browser, real person: see src/lib/turnstile.ts.
  if (!(await verifyHuman(formData, clientIp(await headers())))) { fail(TURNSTILE_ERROR); }

  const problem = validateVendorApplication(input);
  if (problem) fail(problem);

  const decision = await hitPublicFormRateLimit(clientIp(await headers()), input.email);
  if (!decision.allowed) fail(retryMessage(decision.retryAfterSeconds));

  const website = normalizeWebsite(input.website);
  if (website === false) fail("That website address doesn't look right.");
  // validateVendorApplication already rejected the unusable values; these calls
  // are here for the normalized form the database should hold.
  const serviceType = resolveServiceType(input.serviceType, input.serviceTypeOther);
  if (serviceType === false) fail("Please choose the type of service you provide.");
  const businessNumber = normalizeBusinessNumber(input.businessNumber);
  if (businessNumber === false) fail("That business number doesn't look right.");

  const taken = await one<{ id: string }>(
    `SELECT CAST(id AS CHAR) AS id FROM dtl_vendors WHERE contactEmail = ?`,
    [input.email]
  );
  if (taken) {
    fail("There is already a partner application for that email. Try signing in instead.");
  }

  // Login lives in Supabase Auth; the partner record lives in the shared MySQL
  // DB (dtl_vendors), keyed by the Supabase user id - same split as the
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
       (supabaseUserId, businessName, contactEmail, contactName, phone, website, description,
        serviceType, address, serviceArea, businessNumber, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    [
      userId,
      input.businessName,
      input.email,
      input.contactName,
      input.phone,
      website,
      input.description,
      serviceType,
      input.address,
      input.serviceArea,
      businessNumber,
    ]
  );

  const summary: VendorApplicationSummary = {
    businessName: input.businessName,
    contactName: input.contactName,
    email: input.email,
    phone: input.phone,
    website,
    description: input.description,
    serviceType,
    address: input.address,
    serviceArea: input.serviceArea,
    businessNumber,
  };
  // The account and the application row already exist, so the confirmations go
  // out after the response rather than making the applicant watch two Resend
  // round trips finish.
  after(async () => {
    await sendEmail(
      input.email,
      "We got your DARE to LOVE partner application",
      vendorApplicationReceivedHtml()
    );
    const notify = adminNotifyEmail();
    if (notify) {
      await sendEmail(
        notify,
        `New partner application: ${input.businessName}`,
        adminNewVendorApplicationHtml(summary)
      );
    }
  });

  // The application exists now, so it is no longer an unfinished one.
  const draftKey = s("draftKey");
  if (isDraftKey(draftKey)) await deleteDraft(draftKey);

  redirect("/partners/join?submitted=1");
}
