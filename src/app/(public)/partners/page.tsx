import type { Metadata } from "next";
/* eslint-disable @next/next/no-img-element */
import { PageHero } from "@/components/PageHero";
import { getSupabaseAdmin } from "@/lib/db/server";
import type { VendorPost } from "@/lib/db/types";

export const metadata: Metadata = { title: "Partners | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

export default async function PartnersPage() {
  let posts: (VendorPost & { vendors: { business_name: string } })[] = [];
  try {
    const db = getSupabaseAdmin();
    const { data } = await db.from("vendor_posts").select("*, vendors(business_name)").eq("status", "approved").order("created_at", { ascending: false });
    posts = (data ?? []) as typeof posts;
  } catch (error) {
    console.warn(String(error));
  }

  return (
    <>
      <PageHero
        eyebrow="Good neighbours make great games"
        title="Community partners"
        intro="Local organizations, vendors, and places to play that help our community stay active and connected."
      />
      <section className="court-grid px-5 py-16 sm:px-8 md:py-20">
        <div className="mx-auto max-w-6xl">
          {posts.length === 0 ? (
            <div className="max-w-3xl rounded-2xl border-2 border-black bg-sun p-8 md:p-10">
              <p className="eyebrow">Coming soon</p>
              <h2 className="mt-3 font-display text-3xl uppercase">Partner announcements are on the way</h2>
              <p className="mt-4 text-xl">We’re building a trusted network of places and people that make it easier to start playing.</p>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <article key={post.id} className="card-lift flex overflow-hidden rounded-xl border-2 border-ink bg-white flex-col">
                  {post.image_url && <img src={post.image_url} alt="" className="h-52 w-full border-b-2 border-ink object-cover" />}
                  <div className="flex flex-1 flex-col p-6">
                    <p className="eyebrow text-sm text-brand">{post.vendors?.business_name}</p>
                    <h2 className="mt-2 font-display text-2xl uppercase">{post.title}</h2>
                    <p className="mt-3 flex-1 text-lg">{post.body}</p>
                    {post.link_url && <a href={post.link_url} rel="nofollow noopener" target="_blank" className="mt-6 font-bold underline decoration-2 underline-offset-4">Learn more →</a>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
