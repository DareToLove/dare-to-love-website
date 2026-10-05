"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The admin sidebar, grouped by what staff are doing rather than listed flat.
 *
 * Twenty-one links in one column gave no sense of where anything was, and no
 * link showed which page you were on. Groups follow a staff member's week:
 * tonight's courts first, setup and people after, rarely-used tools last.
 */
const GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Day to day",
    links: [
      { href: "/admin", label: "Today" },
      { href: "/admin/calendar", label: "Calendar" },
      { href: "/admin/attendance", label: "Attendance" },
      { href: "/admin/registrations", label: "Registrations" },
      { href: "/admin/members", label: "Members" },
    ],
  },
  {
    title: "Courts & programs",
    links: [
      { href: "/admin/venues/new", label: "Add a venue" },
      { href: "/admin/ambassadors", label: "Ambassadors" },
      { href: "/admin/coaches", label: "Coaches" },
      { href: "/admin/clinics", label: "Clinics" },
      { href: "/admin/lessons", label: "Lessons" },
      { href: "/admin/events", label: "Events" },
    ],
  },
  {
    title: "Codes & email",
    links: [
      { href: "/admin/codes", label: "Codes" },
      { href: "/admin/promos", label: "Promos" },
      { href: "/admin/code-requests", label: "Code requests" },
      { href: "/admin/campaigns", label: "Campaigns" },
      { href: "/admin/shop", label: "Shop" },
      { href: "/admin/email", label: "Email" },
    ],
  },
  {
    title: "Applications",
    links: [
      { href: "/admin/volunteers", label: "Volunteers" },
      { href: "/admin/vendors", label: "Vendors" },
      { href: "/admin/applications", label: "Unfinished" },
    ],
  },
  {
    title: "Records",
    links: [
      { href: "/admin/reports", label: "Reports" },
      { href: "/admin/import", label: "Import" },
      { href: "/admin/security", label: "Security" },
    ],
  },
];

/** "/admin" only matches itself; every other link also owns its sub-pages. */
function isActive(href: string, pathname: string): boolean {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function Links({ pathname }: { pathname: string }) {
  return (
    <div className="space-y-5">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1 text-sm font-bold uppercase tracking-wider text-white/60">
            {group.title}
          </p>
          <ul>
            {group.links.map((link) => {
              const active = isActive(link.href, pathname);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-lg px-3 py-2 text-lg ${
                      active ? "bg-white font-bold text-ink" : "hover:bg-white/10"
                    }`}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function AdminNav({ signOut }: { signOut: React.ReactNode }) {
  const pathname = usePathname();
  const current = GROUPS.flatMap((g) => g.links).find((l) => isActive(l.href, pathname));
  return (
    <>
      {/* Phones: one line naming the page, the full list behind a tap. The old
          layout wrapped all 21 links across the top of every page. */}
      <details className="lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 text-lg font-bold">
          <span>{current?.label ?? "Menu"}</span>
          <span aria-hidden="true">Menu ▾</span>
        </summary>
        <nav aria-label="Admin" className="px-2 pb-4">
          <Links pathname={pathname} />
          <div className="mt-5 px-3">{signOut}</div>
        </nav>
      </details>
      <nav aria-label="Admin" className="hidden px-2 pb-6 lg:block">
        <Links pathname={pathname} />
        <div className="mt-6 px-3">{signOut}</div>
      </nav>
    </>
  );
}
