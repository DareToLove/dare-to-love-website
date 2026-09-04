import type { SVGProps } from "react";

/**
 * Small line-icon set (stroke = currentColor), inline so there's no icon
 * dependency. Matches the sister site's icon-forward cards while staying in
 * Dare's house weight. 24px grid, 2px stroke.
 */
export type IconName =
  | "pin"
  | "calendar"
  | "users"
  | "spark"
  | "whistle"
  | "sun"
  | "arrow"
  | "check"
  | "heart"
  | "search"
  | "chevron"
  | "menu"
  | "close"
  | "plus"
  | "printer"
  | "copy"
  | "alert";

const paths: Record<IconName, React.ReactNode> = {
  pin: (
    <>
      <path d="M12 21s-7-5.2-7-11a7 7 0 1 1 14 0c0 5.8-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
      <path d="M3.5 9.5h17M8 3v3M16 3v3" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0M16 6.2a3 3 0 0 1 0 5.6M17.5 19.5a5.2 5.2 0 0 0-2.3-4.3" />
    </>
  ),
  spark: (
    <>
      <path d="M13 3 5 13.5h5L11 21l8-10.5h-5L13 3Z" />
    </>
  ),
  whistle: (
    <>
      <path d="M3 11h9l6-2.5V13a5 5 0 1 1-9-3" />
      <circle cx="7.5" cy="14.5" r="2.4" />
      <path d="M13 6.5h4" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8" />
    </>
  ),
  arrow: (
    <>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </>
  ),
  check: (
    <>
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
    </>
  ),
  heart: (
    <>
      <path d="M12 20s-7-4.6-7-9.6A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 7-1.6c1.4 1.4 1.4 3.9 0 5.6-1.5 2.4-7 9-7 9Z" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  // Points down. Rotate with a class where it has to point the other way, so
  // the open and closed states are visibly the same mark turning over.
  chevron: (
    <>
      <path d="m6 9.5 6 6 6-6" />
    </>
  ),
  menu: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </>
  ),
  close: (
    <>
      <path d="M6 6l12 12M18 6 6 18" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  printer: (
    <>
      <path d="M7 9V3.5h10V9" />
      <path d="M7 18H5.5A2.5 2.5 0 0 1 3 15.5v-4A2.5 2.5 0 0 1 5.5 9h13a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5H17" />
      <rect x="7" y="14.5" width="10" height="6" rx="1" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2" />
      <path d="M15.5 8.5V6A2 2 0 0 0 13.5 4h-7.5A2 2 0 0 0 4 6v7.5a2 2 0 0 0 2 2h2.5" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.5 21 19H3l9-15.5Z" />
      <path d="M12 10v4M12 16.5v.5" />
    </>
  ),
};

export function Icon({
  name,
  className = "h-6 w-6",
  ...props
}: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
