import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ClarityScript } from "@/components/ClarityScript";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      {/* Analytics covers the public site only; staff and partner pages are
          outside this layout on purpose. */}
      <ClarityScript />
    </>
  );
}
