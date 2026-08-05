import Image from "next/image";

/**
 * `compact` is for pages whose real content is a control the visitor came to
 * use - the court finder's search and filter bar. The full-height hero pushes
 * that bar below the fold, so those pages get a shorter banner and the filters
 * stay on screen when someone lands.
 */
export function PageHero({
  eyebrow,
  title,
  intro,
  image,
  imageAlt,
  compact = false,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  image?: string;
  imageAlt?: string;
  compact?: boolean;
}) {
  return (
    <section className="overflow-hidden bg-night text-white">
      <div
        className={`mx-auto grid max-w-[90rem] lg:grid-cols-[0.9fr_1.1fr] ${
          compact ? "min-h-[14rem]" : "min-h-[27rem]"
        }`}
      >
        <div
          className={`relative z-10 flex items-center px-5 sm:px-8 lg:px-14 xl:pl-24 ${
            compact ? "py-7 lg:py-8" : "py-14"
          }`}
        >
          <div className="max-w-2xl">
            <p className="eyebrow text-sun">{eyebrow}</p>
            <h1
              className={`font-display uppercase leading-[0.98] ${
                compact ? "mt-3 text-3xl sm:text-4xl" : "mt-4 text-4xl sm:text-5xl md:text-6xl"
              }`}
            >
              {title}
            </h1>
            <p
              className={`max-w-xl leading-relaxed text-white/85 ${
                compact ? "mt-3 text-lg" : "mt-6 text-xl md:text-2xl"
              }`}
            >
              {intro}
            </p>
          </div>
        </div>
        {image ? (
          <div className={`relative lg:min-h-full ${compact ? "min-h-48" : "min-h-72"}`}>
            <Image
              src={image}
              alt={imageAlt ?? ""}
              fill
              quality={90}
              loading="eager"
              className="object-cover"
              sizes="(min-width: 1024px) 60vw, 100vw"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-night via-night/15 to-transparent lg:block" />
          </div>
        ) : (
          <div className="court-grid relative hidden overflow-hidden bg-brand lg:block">
            <span className="absolute -right-24 top-1/2 h-96 w-96 -translate-y-1/2 rounded-full border-[38px] border-white/15" />
            <span className="absolute right-28 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full bg-sun" />
          </div>
        )}
      </div>
    </section>
  );
}
