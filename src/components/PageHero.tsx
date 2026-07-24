import Image from "next/image";

export function PageHero({
  eyebrow,
  title,
  intro,
  image,
  imageAlt,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  image?: string;
  imageAlt?: string;
}) {
  return (
    <section className="overflow-hidden bg-night text-white">
      <div className="mx-auto grid min-h-[27rem] max-w-[90rem] lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative z-10 flex items-center px-5 py-14 sm:px-8 lg:px-14 xl:pl-24">
          <div className="max-w-2xl">
            <p className="eyebrow text-sun">{eyebrow}</p>
            <h1 className="mt-4 font-display text-4xl uppercase leading-[0.98] sm:text-5xl md:text-6xl">
              {title}
            </h1>
            <p className="mt-6 max-w-xl text-xl leading-relaxed text-white/85 md:text-2xl">
              {intro}
            </p>
          </div>
        </div>
        {image ? (
          <div className="relative min-h-72 lg:min-h-full">
            <Image src={image} alt={imageAlt ?? ""} fill quality={90} className="object-cover" sizes="(min-width: 1024px) 60vw, 100vw" />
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
