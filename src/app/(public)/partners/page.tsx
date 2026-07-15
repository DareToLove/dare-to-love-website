import type { Metadata } from "next";
/* eslint-disable @next/next/no-img-element */
import { getSupabaseAdmin } from "@/lib/db/server";
import type { VendorPost } from "@/lib/db/types";

export const metadata: Metadata = { title: "Partners | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function PartnersPage() {
  let posts: (VendorPost & { vendors: { business_name: string } })[] = [];
  try {
    const db = getSupabaseAdmin();
    const { data } = await db
      .from("vendor_posts")
      .select("*, vendors(business_name)")
      .eq("status", "approved")
      .order("created_at", { ascending: false });
    posts = (data ?? []) as typeof posts;
  } catch (e) {
    console.warn(String(e));
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="font-display text-4xl md:text-5xl uppercase mb-4">Partners</h1>
      <p className="text-xl max-w-prose mb-10">
        Community partners and places to play.
      </p>
      {posts.length === 0 ? (
        <p className="text-xl">Partner announcements coming soon.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {posts.map((p) => (
            <article key={p.id} className="border-2 border-ink p-6 flex flex-col gap-3">
              {p.image_url && (
                <img src={p.image_url} alt="" className="w-full max-h-48 object-cover" />
              )}
              <p className="text-brand font-bold uppercase tracking-wide">
                {p.vendors?.business_name}
              </p>
              <h2 className="font-display text-xl uppercase">{p.title}</h2>
              <p className="text-lg flex-1">{p.body}</p>
              {p.link_url && (
                <a href={p.link_url} rel="nofollow noopener" target="_blank"
                  className="text-lg underline underline-offset-4 font-bold">
                  Learn more →
                </a>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
