import type { Metadata } from "next";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { Button } from "@/components/Button";
import { q } from "@/lib/db/mysql";

export const metadata: Metadata = { title: "Partners | DARE to LOVE Sports Club" };
export const dynamic = "force-dynamic";

interface PartnerPost {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  link_url: string | null;
  business_name: string;
}

export default async function PartnersPage() {
  let posts: PartnerPost[] = [];
  try {
    posts = await q<PartnerPost>(
      `SELECT CAST(p.id AS CHAR) AS id, p.title, p.body, p.imageUrl AS image_url,
              p.linkUrl AS link_url, v.businessName AS business_name
         FROM dtl_vendor_posts p JOIN dtl_vendors v ON v.id = p.vendorId
        WHERE p.status = 'approved' AND v.status = 'approved'
        ORDER BY p.createdAt DESC`
    );
  } catch (error) {
    console.warn(String(error));
  }

  return (
    <>
      <PageHero
        eyebrow="Good neighbours make great games"
        title="Community partners"
        intro="Local organizations, vendors, and places to play that help our community stay active and connected."
        image="/images/community-group.jpg"
        imageAlt="A diverse group of community members together outdoors"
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
                    <p className="eyebrow text-sm text-brand">{post.business_name}</p>
                    <h2 className="mt-2 font-display text-2xl uppercase">{post.title}</h2>
                    <p className="mt-3 flex-1 text-lg">{post.body}</p>
                    {post.link_url && <a href={post.link_url} rel="nofollow noopener" target="_blank" className="mt-6 font-bold underline decoration-2 underline-offset-4">Learn more →</a>}
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="mt-16 flex flex-col gap-6 rounded-2xl border-2 border-ink bg-brand-tint p-8 md:flex-row md:items-center md:justify-between md:p-10">
            <div className="max-w-2xl">
              <p className="eyebrow text-brand">Local business?</p>
              <h2 className="mt-3 font-display text-3xl uppercase">Become a partner</h2>
              <p className="mt-4 text-xl">
                Approved partners post straight to this page, in front of players across
                Mississauga, Brampton, and Bolton.
              </p>
            </div>
            <div className="flex flex-col gap-3 md:shrink-0">
              <Button href="/partners/join" size="lg">Apply to join</Button>
              <Link
                href="/vendor/login"
                className="text-center text-lg font-bold underline decoration-2 underline-offset-4"
              >
                Partner sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
