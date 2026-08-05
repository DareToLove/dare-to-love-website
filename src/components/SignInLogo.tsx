import Image from "next/image";
import Link from "next/link";

/**
 * Sign-in pages render outside the public layout, so they have no Header and no
 * way back to the site. This is that way back: the club logo, top left, linking
 * home - the placement people already expect from the header.
 */
export function SignInLogo() {
  return (
    <div className="mb-10">
      <Link
        href="/"
        aria-label="DARE to LOVE Sports Club - back to home page"
        className="inline-flex min-h-12 items-center rounded-lg focus-visible:outline focus-visible:outline-3 focus-visible:outline-brand focus-visible:outline-offset-2"
      >
        <Image
          src="/logo.png"
          alt="DARE to LOVE Sports Club"
          width={150}
          height={44}
          priority
          className="h-11 w-auto"
          style={{ width: "auto" }}
        />
      </Link>
    </div>
  );
}
