import { requireVendor } from "@/lib/auth";
import { one, q } from "@/lib/db/mysql";
import { deletePost, saveVendorProfile, upsertPost } from "./actions";
import { signOut } from "@/lib/auth-actions";
import { ServiceTypeField } from "@/components/ServiceTypeField";
import {
  ADDRESS_MAX,
  DESCRIPTION_MAX,
  SERVICE_AREA_MAX,
} from "@/lib/vendor-application";
import type { Vendor, VendorPost } from "@/lib/db/types";

export const dynamic = "force-dynamic";

const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
const labelCls = "block font-bold text-lg mb-1";

/** What each post status means to the partner who wrote it. */
const POST_STATE: Record<string, { label: string; cls: string; note: string }> = {
  approved: {
    label: "Live",
    cls: "text-go",
    note: "On the Partners page now.",
  },
  pending_approval: {
    label: "Waiting for approval",
    cls: "text-amber-700",
    note: "Somebody at the club reads every post before it goes up.",
  },
  archived: {
    label: "Taken down",
    cls: "text-ink/60",
    note: "The club has taken this one down. Edit it to send it back for approval.",
  },
};

function Shell({
  businessName,
  children,
}: {
  businessName: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <h1 className="font-display text-3xl uppercase">
          Partner portal{businessName ? `: ${businessName}` : ""}
        </h1>
        <div className="flex items-center gap-4">
          <a href="/admin/change-password" className="text-lg underline underline-offset-4">
            Change password
          </a>
          <form action={signOut}>
            <button className="text-lg underline underline-offset-4">Sign out</button>
          </form>
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * The partner's own business details.
 *
 * Shown to a partner still waiting as well as an approved one. Waiting can last
 * days, and the alternative to this form is emailing the club to correct a typo
 * in your own phone number.
 */
function BusinessDetails({ vendor }: { vendor: Vendor }) {
  return (
    <section id="business" className="mb-12">
      <h2 className="font-bold text-2xl mb-3">Your business</h2>
      <p className="text-lg mb-4">
        What the club holds on file, and what the Partners page shows about you. Change it
        whenever it stops being true.
      </p>
      <form action={saveVendorProfile} className="space-y-4">
        <div>
          <label className={labelCls} htmlFor="businessName">Business name</label>
          <input id="businessName" name="businessName" required maxLength={200}
            defaultValue={vendor.business_name} className={inputCls} />
        </div>

        <ServiceTypeField
          inputCls={inputCls}
          labelCls={labelCls}
          initial={vendor.service_type ?? ""}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="contactName">Contact name</label>
            <input id="contactName" name="contactName" required maxLength={200}
              defaultValue={vendor.contact_name ?? ""} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="phone">Business phone</label>
            <input id="phone" name="phone" type="tel" required
              defaultValue={vendor.phone ?? ""} className={inputCls} />
          </div>
        </div>

        <div>
          <label className={labelCls} htmlFor="website">Website (optional)</label>
          <input id="website" name="website" defaultValue={vendor.website ?? ""}
            placeholder="example.com" className={inputCls} />
        </div>

        <div>
          <label className={labelCls} htmlFor="address">Business address</label>
          <input id="address" name="address" required maxLength={ADDRESS_MAX}
            defaultValue={vendor.address ?? ""} className={inputCls} />
        </div>

        <div>
          <label className={labelCls} htmlFor="serviceArea">Areas you serve</label>
          <input id="serviceArea" name="serviceArea" required maxLength={SERVICE_AREA_MAX}
            defaultValue={vendor.service_area ?? ""} className={inputCls} />
        </div>

        <div>
          <label className={labelCls} htmlFor="businessNumber">
            Business number (optional)
          </label>
          <input id="businessNumber" name="businessNumber" maxLength={40}
            defaultValue={vendor.business_number ?? ""} className={inputCls} />
        </div>

        <div>
          <label className={labelCls} htmlFor="description">What does your business do?</label>
          <textarea id="description" name="description" rows={4} required maxLength={DESCRIPTION_MAX}
            defaultValue={vendor.description ?? ""}
            className="w-full border-2 border-ink px-3 py-2 text-lg" />
        </div>

        <p className="text-base">
          Your sign-in email is <strong>{vendor.contact_email}</strong>. To change it, email{" "}
          <a href="mailto:daretolovesportsclub@yahoo.com" className="underline underline-offset-4">
            daretolovesportsclub@yahoo.com
          </a>
          .
        </p>

        <button className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
          Save details
        </button>
      </form>
    </section>
  );
}

export default async function VendorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; edit?: string; saved?: string }>;
}) {
  const session = await requireVendor();
  const { error, edit, saved } = await searchParams;

  const vendor = session.vendorId
    ? await one<Vendor>(
        `SELECT CAST(id AS CHAR) AS id, businessName AS business_name,
                contactEmail AS contact_email, contactName AS contact_name, phone, website,
                description, serviceType AS service_type, address, serviceArea AS service_area,
                businessNumber AS business_number, status, createdAt AS created_at
           FROM dtl_vendors WHERE id = ?`,
        [session.vendorId]
      )
    : null;

  const notice = error ? (
    <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">
      {error}
    </p>
  ) : saved ? (
    <p role="status" className="rounded-xl mb-6 border-2 border-ink bg-court p-4 text-lg font-bold">
      Your details are saved.
    </p>
  ) : null;

  if (session.status === "pending") {
    return (
      <Shell businessName={session.businessName}>
        <div className="rounded-xl border-2 border-ink bg-sun p-6 text-lg mb-12">
          <h2 className="font-display text-2xl uppercase">Your application is being reviewed</h2>
          <p className="mt-3">
            Someone from the club reads every application by hand. We&rsquo;ll email you as
            soon as you&rsquo;re approved, and posting opens up right here.
          </p>
          <p className="mt-3">
            Need to reach us sooner? Email{" "}
            <a
              href="mailto:daretolovesportsclub@yahoo.com"
              className="break-words underline underline-offset-4"
            >
              daretolovesportsclub@yahoo.com
            </a>{" "}
            or text 416-712-9992.
          </p>
        </div>
        {notice}
        {/* Waiting is not a reason to be locked out of your own phone number. */}
        {vendor && <BusinessDetails vendor={vendor} />}
      </Shell>
    );
  }

  if (session.status === "rejected") {
    return (
      <Shell businessName={session.businessName}>
        <div className="rounded-xl border-2 border-ink p-6 text-lg">
          <h2 className="font-display text-2xl uppercase">This partner account is closed</h2>
          <p className="mt-3">
            We aren&rsquo;t able to take this partnership forward right now. If you think
            that&rsquo;s a mistake, email{" "}
            <a
              href="mailto:daretolovesportsclub@yahoo.com"
              className="break-words underline underline-offset-4"
            >
              daretolovesportsclub@yahoo.com
            </a>{" "}
            and we&rsquo;ll take another look.
          </p>
        </div>
      </Shell>
    );
  }

  const posts = session.vendorId
    ? await q<VendorPost>(
        `SELECT CAST(id AS CHAR) AS id, CAST(vendorId AS CHAR) AS vendor_id, title, body,
                imageUrl AS image_url, linkUrl AS link_url, status, createdAt AS created_at
           FROM dtl_vendor_posts WHERE vendorId = ? ORDER BY createdAt DESC`,
        [session.vendorId]
      )
    : [];

  const editing = posts.find((p) => p.id === edit) ?? null;

  return (
    <Shell businessName={session.businessName}>
      {notice}

      {vendor && <BusinessDetails vendor={vendor} />}

      <h2 className="font-bold text-2xl mb-3">{editing ? "Edit post" : "New post"}</h2>
      <p className="text-lg mb-4">
        Posts appear on the public Partners page after the club approves them.
      </p>
      <form action={upsertPost} className="space-y-4 mb-12">
        {editing && <input type="hidden" name="id" value={editing.id} />}
        <div>
          <label className={labelCls} htmlFor="title">Title</label>
          <input id="title" name="title" required defaultValue={editing?.title ?? ""} className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="body">Text</label>
          <textarea id="body" name="body" rows={4} defaultValue={editing?.body ?? ""}
            className="w-full border-2 border-ink px-3 py-2 text-lg" />
        </div>
        <div>
          <label className={labelCls} htmlFor="imageUrl">Image URL (optional)</label>
          <input id="imageUrl" name="imageUrl" type="url" defaultValue={editing?.image_url ?? ""} className={inputCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="linkUrl">Link URL (optional)</label>
          <input id="linkUrl" name="linkUrl" type="url" defaultValue={editing?.link_url ?? ""} className={inputCls} />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <button className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
            {editing ? "Save (goes back for approval)" : "Submit for approval"}
          </button>
          {editing && (
            <a href="/vendor" className="text-lg underline underline-offset-4">
              Cancel editing
            </a>
          )}
        </div>
      </form>

      <h2 className="font-bold text-2xl mb-3">Your posts</h2>
      <ul className="space-y-3">
        {posts.map((p) => {
          const state = POST_STATE[p.status] ?? {
            label: p.status.replace("_", " "),
            cls: "text-ink/60",
            note: "",
          };
          return (
            <li key={p.id} className="rounded-xl border-2 border-ink p-4 text-lg">
              <div className="flex flex-wrap justify-between gap-2">
                <strong>{p.title}</strong>
                <span className={`font-bold ${state.cls}`}>{state.label}</span>
              </div>
              {p.body && <p className="text-base mt-1">{p.body}</p>}
              {state.note && <p className="text-base mt-1 text-ink/70">{state.note}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <a href={`/vendor?edit=${p.id}`} className="underline underline-offset-4">
                  Edit
                </a>
                {/* Their own post, so theirs to withdraw. The club's Archive is
                    a different thing and stays in the admin. */}
                <form action={deletePost}>
                  <input type="hidden" name="id" value={p.id} />
                  <button className="text-brand underline underline-offset-4">Delete</button>
                </form>
              </div>
            </li>
          );
        })}
        {posts.length === 0 && <li className="text-lg">No posts yet.</li>}
      </ul>
    </Shell>
  );
}
