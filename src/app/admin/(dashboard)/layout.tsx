import { requireRole } from "@/lib/auth";
import { signOut } from "@/lib/auth-actions";
import { AdminNav } from "@/components/admin/AdminNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  return (
    <div className="min-h-dvh flex flex-col lg:flex-row">
      {/* Sticky on desktop so the menu stays in reach on long lists. */}
      <aside className="bg-ink text-white lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:overflow-y-auto shrink-0 no-print">
        <div className="p-4 font-display text-xl uppercase">DTL Admin</div>
        <AdminNav
          signOut={
            <form action={signOut}>
              <button className="text-lg underline underline-offset-4">Sign out</button>
            </form>
          }
        />
      </aside>
      <main className="flex-1 min-w-0 bg-white p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
