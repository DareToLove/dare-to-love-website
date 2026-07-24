import { q } from "@/lib/db/mysql";
import { createVendor, setPostStatus } from "./actions";
import type { Vendor, VendorPost } from "@/lib/db/types";

export const dynamic = "force-dynamic";

export default async function VendorsAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const vendors = await q<Vendor>(
    `SELECT CAST(id AS CHAR) AS id, businessName AS business_name, contactEmail AS contact_email
       FROM dtl_vendors ORDER BY businessName`
  );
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
        <p role="alert" className="mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">{error}</p>
      )}

      <h2 className="font-bold text-2xl mb-3">Create vendor account</h2>
      <form action={createVendor} className="flex flex-wrap gap-3 mb-10">
        <input name="businessName" placeholder="Business name" required className={inputCls} />
        <input name="contactEmail" placeholder="Login email" type="email" required className={inputCls} />
        <input name="password" placeholder="Temporary password (8+)" type="text" required minLength={8} className={inputCls} />
        <button className="min-h-12 px-5 border-2 border-ink bg-brand text-white font-bold text-lg">Create</button>
      </form>

      <h2 className="font-bold text-2xl mb-3">Vendor list</h2>
      <ul className="space-y-2 mb-10">
        {vendors.map((v) => (
          <li key={v.id} className="border-2 border-ink p-3 text-lg">
            <strong>{v.business_name}</strong> · {v.contact_email}
          </li>
        ))}
        {vendors.length === 0 && <li className="text-lg">No vendors yet.</li>}
      </ul>

      <h2 className="font-bold text-2xl mb-3">Posts</h2>
      <ul className="space-y-4">
        {posts.map((p) => (
          <li key={p.id} className="border-2 border-ink p-4">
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
                <form action={setPostStatus}>
                  <input type="hidden" name="postId" value={p.id} />
                  <input type="hidden" name="status" value="approved" />
                  <button className="min-h-10 px-3 border-2 border-go text-go font-bold hover:bg-go hover:text-white">
                    Approve
                  </button>
                </form>
              )}
              {p.status !== "archived" && (
                <form action={setPostStatus}>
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
