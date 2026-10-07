import type { Metadata } from "next";
import { Montserrat, Jost, Archivo_Black } from "next/font/google";
import "./globals.css";
import { CORE_KEYWORDS } from "@/lib/seo-keywords";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"] });
const jost = Jost({ variable: "--font-jost", subsets: ["latin"] });
const archivoBlack = Archivo_Black({
  variable: "--font-archivo-black",
  weight: "400",
  subsets: ["latin"],
});

const DESCRIPTION =
  "Community sports for adults 50+ and families in Mississauga, Brampton and Bolton: pickleball, basketball and summer camps since 1999.";

// Absolute URLs for shared links come from the deployed origin, so a preview
// build never advertises localhost as the canonical site.
//
// The card is the pre-cropped 1200x630 in public/og, not the source photo:
// home-hero.jpg is 1800x1200, and declaring a 3:2 photo as 1.91:1 hands every
// crawler a size it does not have. This is the fallback inherited by every
// page without its own pageMetadata() - /thank-you and the 404 included.
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://daretolovesports.ca";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "DARE to LOVE Sports Club",
  description: DESCRIPTION,
  keywords: [...CORE_KEYWORDS],
  openGraph: {
    type: "website",
    siteName: "DARE to LOVE Sports Club",
    title: "DARE to LOVE Sports Club",
    description: DESCRIPTION,
    url: "/",
    images: [{ url: "/og/home.jpg", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "DARE to LOVE Sports Club",
    description: DESCRIPTION,
    images: ["/og/home.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${montserrat.variable} ${jost.variable} ${archivoBlack.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
