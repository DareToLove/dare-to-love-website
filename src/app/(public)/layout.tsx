import { Suspense } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ClarityScript } from "@/components/ClarityScript";
import { GoogleAnalyticsScript } from "@/components/GoogleAnalyticsScript";
import { StickyMobileCta } from "@/components/StickyMobileCta";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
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
