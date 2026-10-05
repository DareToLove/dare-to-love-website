/* eslint-disable @next/next/no-img-element -- product images are links staff paste, not files in /public */
import { PageHero } from "@/components/PageHero";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { pageMetadata } from "@/lib/seo";
import { listProducts } from "@/lib/queries/shop";
import { canBuyOnline, maxQuantity } from "@/lib/shop";
import { formatPriceWithHst } from "@/lib/tax";
import { BuyForm, InterestForm } from "@/components/ShopForms";

export const metadata = pageMetadata({
  title: "Shop",
  description: "Pickleball paddles and gear from DARE to LOVE Sports Club, picked up at your court.",
  path: "/shop",
  image: "/og/pickleball.jpg",
  imageAlt: "A pickleball paddle and ball on a blue court by the net",
});
export const dynamic = "force-dynamic";

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ interest?: string; cancelled?: string }>;
}) {
  const { interest, cancelled } = await searchParams;
  const products = await listProducts({ activeOnly: true });

  return (
    <>
      <Breadcrumbs trail={[{ name: "Shop", href: "/shop" }]} />
      <PageHero
        compact
        eyebrow="Gear"
        title="Shop"
        intro="Paddles and gear from the club. Pay online and pick up at your court, or tell us what you are after."
        image="/images/pickleball-paddle.jpg"
        imageAlt="A pickleball paddle and ball on a blue court by the net"
      />

      <section className="px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-8">
          {interest && (
            <p role="status" className="rounded-xl border-2 border-ink bg-sun px-4 py-3 text-lg font-bold">
              Thanks - the club has your request and will email you.
            </p>
          )}
          {cancelled && (
            <p role="status" className="rounded-xl border-2 border-ink bg-court px-4 py-3 text-lg">
              Card payment was cancelled, so nothing was charged. You can try again or pay by e-transfer.
            </p>
          )}

          {products.map((p) => {
            const buyable = canBuyOnline(p);
            return (
              <article key={p.id} className="rounded-xl border-2 border-ink p-5">
                <div className="flex flex-col gap-4 sm:flex-row">
                  {p.image_url && (
                    <img src={p.image_url} alt={p.name} className="h-40 w-40 rounded-lg border-2 border-ink object-cover" />
                  )}
                  <div>
                    <h2 className="font-display text-2xl uppercase">{p.name}</h2>
                    <p className="mt-1 text-lg font-bold">{formatPriceWithHst(p.price_cents)}</p>
                    {p.description && <p className="mt-2 text-lg whitespace-pre-line">{p.description}</p>}
                    {!buyable && <p className="mt-2 text-lg font-bold text-brand">Sold out for now</p>}
                    {p.stock !== null && p.stock > 0 && p.stock <= 5 && (
                      <p className="mt-2 text-lg">Only {p.stock} left</p>
                    )}
                  </div>
                </div>
                {buyable && (
                  <details className="mt-4">
                    <summary className="min-h-12 cursor-pointer text-lg font-bold underline">Buy online</summary>
                    <BuyForm productId={p.id} maxQuantity={maxQuantity(p)} />
                  </details>
                )}
                <details className="mt-4">
                  <summary className="min-h-12 cursor-pointer text-lg font-bold underline">
                    {buyable ? "Questions first? I'm interested" : "I'm interested - tell me when it's back"}
                  </summary>
                  <InterestForm productId={p.id} />
                </details>
              </article>
            );
          })}

          <article className="rounded-xl border-2 border-ink p-5">
            <h2 className="font-display text-2xl uppercase">
              {products.length ? "Looking for something else?" : "Paddles for sale"}
            </h2>
            <p className="mt-2 text-lg">
              Tell us what you are after and the club will email you what it has.
            </p>
            <InterestForm productId={null} />
          </article>
        </div>
      </section>
    </>
  );
}
