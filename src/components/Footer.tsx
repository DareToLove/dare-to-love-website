import Image from "next/image";
import Link from "next/link";
import { CLUB_EMAIL, CLUB_SMS, CLUB_SMS_E164, RESPONSE_TIME } from "@/lib/seo";

const linkClass = "text-white/80 underline-offset-4 hover:text-white hover:underline";

export function Footer() {
  return (
    <footer className="mt-auto bg-night text-white">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-14 sm:px-8 md:grid-cols-[1.3fr_0.7fr_0.7fr_1fr]">
        <div>
          <Image src="/logo-white.png" alt="DARE to LOVE Sports Club" width={190} height={56} />
          <p className="mt-5 max-w-sm text-lg text-white/75">
            Community sport that builds confidence, connection, wellness, and joy, since 1999.
          </p>
          <p className="mt-5 font-bold text-sun">Mississauga · Brampton · Bolton</p>
        </div>
        <div>
          <h2 className="font-display text-lg uppercase text-sun">Play</h2>
          <ul className="mt-4 space-y-3">
            <li><Link href="/pickleball" className={linkClass}>Pickleball</Link></li>
            <li><Link href="/basketball" className={linkClass}>Basketball</Link></li>
            {/* SUMMER CAMP PAGE OFF
            <li><Link href="/summer-camp" className={linkClass}>Summer Camp</Link></li> */}
            <li><Link href="/lessons" className={linkClass}>Lessons</Link></li>
            <li><Link href="/shop" className={linkClass}>Shop</Link></li>
            <li><Link href="/group-booking" className={linkClass}>Group Bookings</Link></li>
            <li><Link href="/events" className={linkClass}>Upcoming Events</Link></li>
            <li><Link href="/lead-the-way" className={linkClass}>Lead The Way</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="font-display text-lg uppercase text-sun">Club</h2>
          <ul className="mt-4 space-y-3">
            <li><Link href="/who-we-are" className={linkClass}>Our Story</Link></li>
            <li><Link href="/faq" className={linkClass}>Common Questions</Link></li>
            <li><Link href="/volunteer" className={linkClass}>Volunteer</Link></li>
            {/* PARTNERS PAGE OFF
            <li><Link href="/partners" className={linkClass}>Partners</Link></li>
            <li><Link href="/partners/join" className={linkClass}>Become a partner</Link></li> */}
            <li><Link href="/policies" className={linkClass}>Policies</Link></li>
            <li><Link href="/privacy" className={linkClass}>Privacy</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="font-display text-lg uppercase text-sun">Get in touch</h2>
          <ul className="mt-4 space-y-3 text-white/80">
            <li><Link href="/contact" className={linkClass}>Send us a message</Link></li>
            <li><a href={`mailto:${CLUB_EMAIL}`} className={linkClass}>Email the club</a></li>
            <li><a href={`sms:${CLUB_SMS_E164}`} className={linkClass}>Text {CLUB_SMS}</a></li>
            <li className="text-sm">Text messages only</li>
            <li className="text-sm font-bold text-sun">We reply within {RESPONSE_TIME}</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
            <a href="https://www.facebook.com/daretolovesports/" className={linkClass}>Facebook</a>
            <a href="https://www.instagram.com/daretolovesportsclub/" className={linkClass}>Instagram</a>
            <a href="https://www.youtube.com/@DAREtoLOVESportsFaithOverFear" className={linkClass}>YouTube</a>
          </div>
          <p className="mt-6">
            <Link href="/vendor/login" className={linkClass}>Partner sign in</Link>
          </p>
        </div>
      </div>
      <div className="border-t border-white/15 px-5 py-5 text-center text-sm text-white/60">
        © {new Date().getFullYear()} DARE to LOVE Sports Club · Non-profit community sports in Ontario
      </div>
    </footer>
  );
}
