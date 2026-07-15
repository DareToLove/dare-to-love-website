import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-ink text-white mt-auto">
      <div className="mx-auto max-w-6xl px-4 py-12 grid gap-10 md:grid-cols-3">
        <div>
          <h2 className="font-display text-2xl uppercase mb-4">DARE to LOVE Sports Club</h2>
          <p className="text-white/85">
            Promoting team spirit, wellness and fun since 1999. Mississauga · Brampton · Bolton.
          </p>
        </div>
        <div>
          <h3 className="font-bold text-xl mb-3">Get in touch</h3>
          <ul className="space-y-2 text-lg">
            <li>
              <a href="mailto:daretolovesportsclub@yahoo.com" className="underline underline-offset-4">
                daretolovesportsclub@yahoo.com
              </a>
            </li>
            <li>
              <a href="sms:4167129992" className="underline underline-offset-4">
                416-712-9992
              </a>{" "}
              (text only)
            </li>
          </ul>
          <ul className="mt-4 flex gap-4 text-lg">
            <li><a href="https://www.facebook.com/daretolovesports/" className="underline underline-offset-4">Facebook</a></li>
            <li><a href="https://www.instagram.com/daretolovesportsclub/" className="underline underline-offset-4">Instagram</a></li>
            <li><a href="https://www.youtube.com/@DAREtoLOVESportsFaithOverFear" className="underline underline-offset-4">YouTube</a></li>
          </ul>
        </div>
        <div>
          <h3 className="font-bold text-xl mb-3">More</h3>
          <ul className="space-y-2 text-lg">
            <li><Link href="/volunteer" className="underline underline-offset-4">Volunteer</Link></li>
            <li><Link href="/policies" className="underline underline-offset-4">Policies</Link></li>
            <li><Link href="/privacy" className="underline underline-offset-4">Privacy Policy</Link></li>
            <li>
              <a href="https://pklballplus.com" className="underline underline-offset-4">
                Learn more at Pickleball Plus
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15 py-4 text-center text-white/70">
        © {new Date().getFullYear()} DARE to LOVE Sports Club
      </div>
    </footer>
  );
}
