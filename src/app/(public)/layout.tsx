import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ClarityScript } from "@/components/ClarityScript";
import { LockInBanner } from "@/components/LockInBanner";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Scrolls away with the page rather than living inside the sticky
          header, which has no room for it. Removes itself at the deadline. */}
      <LockInBanner />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      {/* Analytics covers the public site only; staff and partner pages are
          outside this layout on purpose. */}
      <ClarityScript />
    </>
  );
}
