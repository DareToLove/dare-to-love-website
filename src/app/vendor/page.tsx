import { requireRole } from "@/lib/auth";
import { q, one } from "@/lib/db/mysql";
import { upsertPost } from "./actions";
import { signOut } from "@/app/admin/login/actions";
import type { VendorPost } from "@/lib/db/types";

export const dynamic = "force-dynamic";

export default async function VendorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; edit?: string }>;
}) {
  const { userId } = await requireRole("vendor");
  const { error, edit } = await searchParams;

  const vendor = await one<{ id: string; business_name: string }>(
    `SELECT CAST(id AS CHAR) AS id, businessName AS business_name
       FROM dtl_vendors WHERE supabaseUserId = ?`,
    [userId]
  );
  const posts = vendor
    ? await q<VendorPost>(
        `SELECT CAST(id AS CHAR) AS id, CAST(vendorId AS CHAR) AS vendor_id, title, body,
                imageUrl AS image_url, linkUrl AS link_url, status, createdAt AS created_at
           FROM dtl_vendor_posts WHERE vendorId = ? ORDER BY createdAt DESC`,
        [vendor.id]
      )
    : [];

  const editing = posts.find((p) => p.id === edit) ?? null;
  const inputCls = "w-full min-h-12 border-2 border-ink px-3 text-lg";
  const labelCls = "block font-bold text-lg mb-1";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <h1 className="font-display text-3xl uppercase">
          Partner portal: {vendor?.business_name}
        </h1>
        <form action={signOut}>
          <button className="text-lg underline underline-offset-4">Sign out</button>
        </form>
      </div>

      {error && (
        <p role="alert" className="mb-6 border-2 border-brand text-brand font-bold p-4 text-lg">{error}</p>
      )}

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
        <button className="min-h-12 px-6 border-2 border-ink bg-brand text-white font-bold text-lg">
          {editing ? "Save (goes back for approval)" : "Submit for approval"}
        </button>
      </form>

      <h2 className="font-bold text-2xl mb-3">Your posts</h2>
      <ul className="space-y-3">
        {posts.map((p) => (
          <li key={p.id} className="border-2 border-ink p-4 text-lg">
            <div className="flex flex-wrap justify-between gap-2">
              <strong>{p.title}</strong>
              <span className={`font-bold ${
                p.status === "approved" ? "text-go" :
                p.status === "pending_approval" ? "text-amber-700" : "text-ink/50"
              }`}>
                {p.status.replace("_", " ")}
              </span>
            </div>
            <p className="text-base mt-1">{p.body}</p>
            <a href={`/vendor?edit=${p.id}`} className="inline-block mt-2 underline underline-offset-4">
              Edit
            </a>
          </li>
        ))}
        {posts.length === 0 && <li className="text-lg">No posts yet.</li>}
      </ul>
    </div>
  );
}
