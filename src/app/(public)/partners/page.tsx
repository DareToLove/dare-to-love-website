import type { Metadata } from "next";
import { Icon } from "@/components/Icon";
/* eslint-disable @next/next/no-img-element */
import { notFound } from "next/navigation";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { Button } from "@/components/Button";
import { q } from "@/lib/db/mysql";
import {
  partnerWebsiteHref,
  partnerWebsiteLabel,
  sponsorsWithLogos,
} from "@/lib/partners";

export const metadata: Metadata = {
  title: "Partners | DARE to LOVE Sports Club",
  description:
    "The local businesses and sponsors backing DARE to LOVE Sports Club, and how your business can join them.",
};
export const dynamic = "force-dynamic";

interface PartnerPost {
  id: string;
  title: string;
  body: string | null;
  image_url: string | null;
  link_url: string | null;
  business_name: string;
}

interface CurrentPartner {
  id: string;
  business_name: string;
  service_type: string | null;
  service_area: string | null;
  description: string | null;
  website: string | null;
}

export default async function PartnersPage() {
  // PARTNERS PAGE OFF - pulled from the public site again: there are no
  // approved vendors or partners yet, so the page renders an empty directory
  // that reads as a broken site rather than a thank-you. The page and its
  // queries are left intact; delete this line to put it back, along with the
  // nav/footer links and the home-page partner CTA (all tagged PARTNERS PAGE OFF).
  notFound();

  let posts: PartnerPost[] = [];
  let partners: CurrentPartner[] = [];
  try {
    posts = await q<PartnerPost>(
      `SELECT CAST(p.id AS CHAR) AS id, p.title, p.body, p.imageUrl AS image_url,
              p.linkUrl AS link_url, v.businessName AS business_name
         FROM dtl_vendor_posts p JOIN dtl_vendors v ON v.id = p.vendorId
        WHERE p.status = 'approved' AND v.status = 'approved'
        ORDER BY p.createdAt DESC`
    );
    partners = await q<CurrentPartner>(
      `SELECT CAST(id AS CHAR) AS id, businessName AS business_name, serviceType AS service_type,
              serviceArea AS service_area, description, website
         FROM dtl_vendors WHERE status = 'approved' ORDER BY businessName`
    );
  } catch (error) {
    console.warn(String(error));
  }

  // Hrefs are resolved once, here, rather than in the markup: a vendor types
  // their own website and rows predating the portal's validation can hold a
  // bare domain or worse. partnerWebsiteHref drops anything that is not plain
  // http(s), so a bad value costs a link and not a visitor.
  const partnerCards = partners.map((p) => ({ ...p, href: partnerWebsiteHref(p.website) }));
  const postCards = posts.map((p) => ({ ...p, href: partnerWebsiteHref(p.link_url) }));

  // Named sponsors the club negotiated by hand. Empty until their artwork
  // arrives, and the strip below is skipped entirely while it is - see
  // NAMED_SPONSORS in src/lib/partners.ts for where each logo slots in.
  const sponsors = sponsorsWithLogos();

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
          <p className="eyebrow text-brand">Thank you</p>
          <h2 className="mt-3 break-words font-display text-3xl uppercase sm:text-4xl">
            Our current partners
          </h2>
          <p className="mt-4 max-w-3xl text-xl">
            These businesses back our courts, our camps, and the players who use them.
            When you can, give them your business back.
          </p>

          {partners.length === 0 ? (
            <div className="mt-8 max-w-3xl rounded-2xl border-2 border-black bg-sun p-8 md:p-10">
              {/* "ANNOUNCEMENTS" in the display face is wider than a 375px
                  phone can fit at text-3xl, so it steps down and may break. */}
              <h3 className="break-words font-display text-2xl uppercase sm:text-3xl">
                Our first partners are on the way
              </h3>
              <p className="mt-4 text-xl">
                We&rsquo;re building a trusted network of places and people that make it
                easier to start playing. Yours could be the first name here.
              </p>
              <div className="mt-6">
                <Button href="/partners/join" size="lg">Join today as a partner</Button>
              </div>
            </div>
          ) : (
            <ul className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {partnerCards.map((partner) => (
                <li
                  key={partner.id}
                  className="card-lift flex flex-col rounded-xl border-2 border-ink bg-white p-6"
                >
                  {partner.service_type && (
                    <p className="eyebrow text-sm text-brand">{partner.service_type}</p>
                  )}
                  <h3 className="mt-2 break-words font-display text-2xl uppercase">
                    {partner.business_name}
                  </h3>
                  {partner.service_area && (
                    <p className="mt-2 flex items-center gap-2 text-base text-ink/70"><Icon name="pin" className="h-4 w-4" />{partner.service_area}</p>
                  )}
                  {partner.description && (
                    <p className="mt-3 flex-1 text-lg">{partner.description}</p>
                  )}
                  {partner.href && (
                    <a
                      href={partner.href}
                      rel="nofollow noopener"
                      target="_blank"
                      className="mt-6 min-h-12 content-center font-bold underline decoration-2 underline-offset-4"
                    >
                      {partnerWebsiteLabel(partner.href)} →
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/*
        Named sponsors, drawn as logos.

        The club owes us artwork for the businesses in NAMED_SPONSORS
        (src/lib/partners.ts) - FCPC and Domino's Pizza Empire at the time of
        writing. Until a logo file lands, that sponsor has no slot and this whole
        strip is skipped, so the page above is the finished page: approved
        vendors out of the database, and nothing hand-placed. Set `logo` on a
        slot and the strip appears with just that one, correctly, without any
        other change here.
      */}
      {sponsors.length > 0 && (
        <section className="border-t-2 border-ink bg-white px-5 py-14 sm:px-8">
          <div className="mx-auto max-w-6xl">
            <p className="eyebrow text-brand">Proudly supported by</p>
            <ul className="mt-8 flex flex-wrap items-center gap-6">
              {sponsors.map((sponsor) => {
                const tile = (
                  <img
                    src={sponsor.logo!}
                    alt={sponsor.name}
                    className="max-h-20 w-auto max-w-[220px] object-contain"
                  />
                );
                return (
                  <li
                    key={sponsor.name}
                    className="flex min-h-28 items-center justify-center rounded-xl border-2 border-ink bg-white px-6 py-4"
                  >
                    {sponsor.href ? (
                      <a href={sponsor.href} rel="nofollow noopener" target="_blank">
                        {tile}
                      </a>
                    ) : (
                      tile
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {posts.length > 0 && (
        <section className="border-t-2 border-ink bg-brand-tint px-5 py-16 sm:px-8 md:py-20">
          <div className="mx-auto max-w-6xl">
            <p className="eyebrow text-brand">From our partners</p>
            <h2 className="mt-3 break-words font-display text-3xl uppercase sm:text-4xl">
              Partner announcements
            </h2>
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {postCards.map((post) => (
                <article key={post.id} className="card-lift flex overflow-hidden rounded-xl border-2 border-ink bg-white flex-col">
                  {post.image_url && <img src={post.image_url} alt="" className="h-52 w-full border-b-2 border-ink object-cover" />}
                  <div className="flex flex-1 flex-col p-6">
                    <p className="eyebrow text-sm text-brand">{post.business_name}</p>
                    <h3 className="mt-2 font-display text-2xl uppercase">{post.title}</h3>
                    <p className="mt-3 flex-1 text-lg">{post.body}</p>
                    {post.href && <a href={post.href} rel="nofollow noopener" target="_blank" className="mt-6 min-h-12 content-center font-bold underline decoration-2 underline-offset-4">Learn more →</a>}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="border-t-2 border-ink bg-ink px-5 py-16 text-white sm:px-8 md:py-20">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow text-sun">Local business?</p>
            <h2 className="mt-3 break-words font-display text-3xl uppercase sm:text-4xl">
              Join today as a partner
            </h2>
            <p className="mt-4 text-xl">
              Partners appear on this page and post straight to it, in front of players
              across Mississauga, Brampton, and Bolton. Applying takes about two minutes,
              and a person reads every one.
            </p>
          </div>
          <div className="flex flex-col gap-3 md:shrink-0">
            <Button href="/partners/join" size="lg">Apply to join</Button>
            <Link
              href="/vendor/login"
              className="min-h-12 content-center text-center text-lg font-bold underline decoration-2 underline-offset-4"
            >
              Partner sign in
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
