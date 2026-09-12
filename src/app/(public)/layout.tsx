import { Suspense } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ClarityScript } from "@/components/ClarityScript";
import { GoogleAnalyticsScript } from "@/components/GoogleAnalyticsScript";
import { StickyMobileCta } from "@/components/StickyMobileCta";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Off screen until it is tabbed to, which is the only time it is any
          use: the header carries nine nav links plus the Register button, and
          without this a keyboard user tabs through all of them on every page
          before reaching the form they came for. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:inline-flex focus:min-h-12 focus:items-center focus:rounded-xl focus:border-2 focus:border-ink focus:bg-white focus:px-5 focus:text-lg focus:font-bold"
      >
        Skip to the main content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <Footer />
      {/* After the footer, not before it: the component renders a spacer the
          height of the bar, and the bar is pinned over the very bottom of the
          viewport - so the spacer has to be the last thing on the page or the
          footer's contact details end up underneath it. */}
      <StickyMobileCta />
      {/* Analytics covers the public site only; staff and partner pages are
          outside this layout on purpose. Google Analytics reads the query
          string to report page views, and useSearchParams has to sit inside a
          Suspense boundary or every page under this layout is forced out of
          static rendering. */}
      <ClarityScript />
      <Suspense fallback={null}>
        <GoogleAnalyticsScript />
      </Suspense>
    </>
  );
}
