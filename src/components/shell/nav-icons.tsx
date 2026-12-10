import type { ReactNode } from "react";
import type { NavIconKey } from "@/lib/shell/nav";

/** Outline drawings, one for each place in the sidebar. */
const PATHS: Record<NavIconKey, ReactNode> = {
  dashboard: (
    <>
      <rect x="3.5" y="3.5" width="7" height="8" rx="1.8" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.8" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.8" />
      <rect x="3.5" y="14.5" width="7" height="6" rx="1.8" />
    </>
  ),
  companies: (
    <>
      <path d="M4 20.5V6.2c0-.9.7-1.7 1.7-1.7h6.6c1 0 1.7.8 1.7 1.7v14.3" />
      <path d="M14 10.5h4.3c1 0 1.7.8 1.7 1.7v8.3" />
      <path d="M2.5 20.5h19M7.5 8.5h3M7.5 12h3M7.5 15.5h3" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="8.2" r="3.7" />
      <path d="M4.8 20c1.3-3.3 4-5 7.2-5s5.9 1.7 7.2 5" />
    </>
  ),
  reception: (
    <>
      <path d="M5 16.5a7 7 0 0 1 14 0" />
      <path d="M3.5 16.5h17M12 9.5v-2M10 7.5h4" />
      <path d="M5.5 19.5h13" />
    </>
  ),
  sales: (
    <>
      <path d="M4 19.5h16" />
      <path d="M6.5 16v-4.5M11 16V8M15.5 16v-6M20 16V5.5" />
    </>
  ),
  engineering: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4 18 18M6 18l1.6-1.6M16.4 7.6 18 6" />
    </>
  ),
  admin: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2.2" />
      <path d="M9 4.5v-.5c0-.6.4-1 1-1h4c.6 0 1 .4 1 1v.5" />
      <path d="M8.5 10h7M8.5 13.5h7M8.5 17h4" />
    </>
  ),
  accounts: (
    <>
      <rect x="3.5" y="6" width="17" height="13" rx="2.4" />
      <path d="M3.5 10h17" />
      <path d="M15 14.5h2.5" />
    </>
  ),
  staff: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M2.8 19.5c1-3 3.3-4.6 6.2-4.6s5.2 1.6 6.2 4.6" />
      <path d="M15.5 5.7a3 3 0 0 1 0 5.7M17.8 15.3c1.7.6 2.9 2 3.5 4.2" />
    </>
  ),
  organization: (
    <>
      <rect x="9" y="3.5" width="6" height="4.5" rx="1.2" />
      <rect x="3" y="16" width="6" height="4.5" rx="1.2" />
      <rect x="15" y="16" width="6" height="4.5" rx="1.2" />
      <path d="M12 8v4M6 16v-2.5c0-.8.7-1.5 1.5-1.5h9c.8 0 1.5.7 1.5 1.5V16" />
    </>
  ),
  "company-docs": (
    <>
      <path d="M7 3.5h7l4.5 4.5v11c0 .9-.7 1.5-1.5 1.5H7c-.8 0-1.5-.6-1.5-1.5V5c0-.9.7-1.5 1.5-1.5Z" />
      <path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h7" />
    </>
  ),
  "all-logs": (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  "company-settings": (
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
};

export function NavIcon({
  name,
  className = "h-5 w-5",
}: {
  name: NavIconKey;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}
