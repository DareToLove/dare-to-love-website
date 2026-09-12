import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { signOut } from "@/lib/auth-actions";

const NAV = [
  { href: "/admin", label: "Today" },
  { href: "/admin/calendar", label: "Calendar" },
  { href: "/admin/venues/new", label: "Add a venue" },
  { href: "/admin/registrations", label: "Registrations" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/codes", label: "Codes" },
  { href: "/admin/promos", label: "Promos" },
  { href: "/admin/campaigns", label: "Campaigns" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/import", label: "Import" },
  { href: "/admin/coaches", label: "Coaches" },
  { href: "/admin/clinics", label: "Clinics" },
  { href: "/admin/lessons", label: "Lessons" },
  { href: "/admin/email", label: "Email" },
  { href: "/admin/ambassadors", label: "Ambassadors" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/vendors", label: "Vendors" },
  { href: "/admin/volunteers", label: "Volunteers" },
  { href: "/admin/applications", label: "Unfinished" },
  { href: "/admin/security", label: "Security" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  return (
    <div className="min-h-dvh flex flex-col lg:flex-row">
      <aside className="bg-ink text-white lg:w-56 shrink-0 no-print">
        <div className="p-4 font-display text-xl uppercase">DTL Admin</div>
        <nav className="flex lg:flex-col flex-wrap gap-1 px-2 pb-4" aria-label="Admin">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className="px-3 py-2 text-lg hover:bg-white/10 block">
              {n.label}
            </Link>
          ))}
          <form action={signOut} className="mt-4 px-3">
            <button className="text-lg underline underline-offset-4">Sign out</button>
          </form>
        </nav>
      </aside>
      <main className="flex-1 p-6 bg-white">{children}</main>
    </div>
  );
}
