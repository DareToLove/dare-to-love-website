import { q } from "@/lib/db/mysql";
import { createVendor, setPostStatus, setVendorStatus } from "./actions";
import type { Vendor, VendorPost } from "@/lib/db/types";

export const dynamic = "force-dynamic";

export default async function VendorsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const vendors = await q<Vendor>(
    `SELECT CAST(id AS CHAR) AS id, businessName AS business_name, contactEmail AS contact_email,
            contactName AS contact_name, phone, website, description, serviceType AS service_type,
            address, serviceArea AS service_area, businessNumber AS business_number,
            status, createdAt AS created_at
       FROM dtl_vendors ORDER BY businessName`
  );
  const pending = vendors.filter((v) => v.status === "pending");
  const posts = await q<VendorPost & { business_name: string }>(
    `SELECT CAST(p.id AS CHAR) AS id, CAST(p.vendorId AS CHAR) AS vendor_id, p.title, p.body,
            p.imageUrl AS image_url, p.linkUrl AS link_url, p.status, p.createdAt AS created_at,
            v.businessName AS business_name
       FROM dtl_vendor_posts p JOIN dtl_vendors v ON v.id = p.vendorId
      ORDER BY p.createdAt DESC`
  );

  const inputCls = "min-h-12 border-2 border-ink px-3 text-lg";

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-3xl uppercase mb-6">Vendors</h1>
      {error && (
        <p role="alert" className="rounded-xl bg-brand-tint/40 mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">{error}</p>
      )}

      <h2 className="font-bold text-2xl mb-3">
        Applications {pending.length > 0 && <span className="text-brand">({pending.length})</span>}
      </h2>
      <ul className="space-y-4 mb-10">
        {pending.map((v) => (
          <li key={v.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4">
            <p className="text-lg">
              <strong>{v.business_name}</strong>
              {v.contact_name && <> · {v.contact_name}</>}
            </p>
            {v.service_type && <p className="text-base mt-1 font-bold">{v.service_type}</p>}
            <p className="text-base mt-1">
              {v.contact_email}
              {v.phone && <> · {v.phone}</>}
            </p>
            {v.website && (
              <p className="text-base mt-1">
                <a href={v.website} target="_blank" rel="nofollow noopener"
                  className="underline underline-offset-4">{v.website}</a>
              </p>
            )}
            {/* The verification details: what to check before approving. */}
            {v.address && <p className="text-base mt-1">{v.address}</p>}
            {v.service_area && <p className="text-base mt-1">Serves: {v.service_area}</p>}
            <p className="text-base mt-1">
              Business number:{" "}
              {v.business_number ?? <span className="text-ink/60">not given</span>}
            </p>
            {v.description && <p className="text-base mt-2">{v.description}</p>}
            <div className="mt-3 flex gap-2">
              <form action={setVendorStatus} className="reveal-actions">
                <input type="hidden" name="vendorId" value={v.id} />
                <input type="hidden" name="status" value="approved" />
                <button className="min-h-10 px-3 border-2 border-go text-go font-bold hover:bg-go hover:text-white">
                  Approve
                </button>
              </form>
              <form action={setVendorStatus} className="reveal-actions">
                <input type="hidden" name="vendorId" value={v.id} />
                <input type="hidden" name="status" value="rejected" />
                <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
                  Decline
                </button>
              </form>
            </div>
          </li>
        ))}
        {pending.length === 0 && <li className="text-lg">No applications waiting.</li>}
      </ul>

      <h2 className="font-bold text-2xl mb-3">Create vendor account</h2>
      <form action={createVendor} className="flex flex-wrap gap-3 mb-10">
        <input name="businessName" placeholder="Business name" required className={inputCls} />
        <input name="contactEmail" placeholder="Login email" type="email" required className={inputCls} />
        <input name="password" placeholder="Temporary password (8+)" type="text" required minLength={8} className={inputCls} />
        <button className="min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">Create</button>
      </form>

      <h2 className="font-bold text-2xl mb-3">Vendor list</h2>
      <p className="text-lg mb-3">
        Closing a partner takes their posts off the Partners page straight away and stops them
        posting again. Nothing is deleted, so reopening puts it all back.
      </p>
      <ul className="space-y-2 mb-10">
        {vendors.map((v) => (
          <li key={v.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-3 text-lg">
            <div className="flex flex-wrap justify-between gap-2">
              <span>
                <strong>{v.business_name}</strong> · {v.contact_email}
                {v.phone && <> · {v.phone}</>}
              </span>
              <span className={`font-bold ${
                v.status === "approved" ? "text-go" :
                v.status === "pending" ? "text-amber-700" : "text-ink/50"
              }`}>
                {v.status}
              </span>
            </div>
            {v.service_type && <p className="text-base mt-1">{v.service_type}</p>}
            {/* An application in the queue above is approved or declined there;
                this is the switch for a partner already on the books. */}
            {v.status !== "pending" && (
              <form action={setVendorStatus} className="reveal-actions mt-2">
                <input type="hidden" name="vendorId" value={v.id} />
                <input
                  type="hidden"
                  name="status"
                  value={v.status === "approved" ? "rejected" : "approved"}
                />
                <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
                  {v.status === "approved" ? "Close this account" : "Reopen this account"}
                </button>
              </form>
            )}
          </li>
        ))}
        {vendors.length === 0 && <li className="text-lg">No vendors yet.</li>}
      </ul>

      <h2 className="font-bold text-2xl mb-3">Posts</h2>
      <ul className="space-y-4">
        {posts.map((p) => (
          <li key={p.id} tabIndex={0} className="rounded-xl reveal-row border-2 border-ink p-4">
            <p className="text-lg">
              <strong>{p.title}</strong> ({p.business_name})
              <span className={`ml-2 font-bold ${
                p.status === "approved" ? "text-go" :
                p.status === "pending_approval" ? "text-amber-700" : "text-ink/50"
              }`}>
                [{p.status.replace("_", " ")}]
              </span>
            </p>
            <p className="text-base mt-1">{p.body}</p>
            {p.link_url && <p className="text-base mt-1 text-ink/70">{p.link_url}</p>}
            <div className="mt-3 flex gap-2">
              {p.status !== "approved" && (
                <form action={setPostStatus} className="reveal-actions">
                  <input type="hidden" name="postId" value={p.id} />
                  <input type="hidden" name="status" value="approved" />
                  <button className="min-h-10 px-3 border-2 border-go text-go font-bold hover:bg-go hover:text-white">
                    Approve
                  </button>
                </form>
              )}
              {p.status !== "archived" && (
                <form action={setPostStatus} className="reveal-actions">
                  <input type="hidden" name="postId" value={p.id} />
                  <input type="hidden" name="status" value="archived" />
                  <button className="min-h-10 px-3 border-2 border-ink font-bold hover:bg-court">
                    Archive
                  </button>
                </form>
              )}
            </div>
          </li>
        ))}
        {posts.length === 0 && <li className="text-lg">No posts yet.</li>}
      </ul>
    </div>
  );
}
