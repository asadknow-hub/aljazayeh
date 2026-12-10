"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { HeaderBack } from "@/components/header/header-back";
import { HeaderClock } from "@/components/header/header-clock";
import { HeaderTitle } from "@/components/header/header-title";
import { useDeclaredBackTarget } from "@/components/providers/page-title-provider";
import { Sidebar } from "@/components/shell/sidebar";
import { TaskBell } from "@/components/shell/task-bell";
import { UserMenu } from "@/components/shell/user-menu";
import { isReservedOrgCode, normalizeOrgCode } from "@/lib/org/code";
import { activeNav, companyNav, type NavGroup } from "@/lib/shell/nav";
import type { ShellCompany } from "@/lib/shell/types";

/** What the sidebar offers before a company is chosen. */
const OUTSIDE_NAV: NavGroup[] = [
  {
    label: "General",
    items: [
      {
        key: "companies",
        label: "Companies",
        icon: "companies",
        href: "/",
        path: "/",
        children: [],
      },
      {
        key: "account",
        label: "Account",
        icon: "account",
        href: "/settings",
        path: "/settings",
        children: [],
      },
    ],
  },
];

function placeOf(href: string): { pathname: string; section: string } {
  const [pathname, query = ""] = href.split("?");
  return {
    pathname: pathname ?? "",
    section: new URLSearchParams(query).get("section") ?? "",
  };
}

/**
 * The frame around every page once signed in: the sidebar on the left, the
 * top bar, and the page itself. On a phone the sidebar is a drawer.
 */
export function AppShell({
  user,
  companies,
  children,
}: {
  user: { name: string };
  companies: ShellCompany[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const declaredBack = useDeclaredBackTarget();
  /** The drawer, on a phone. */
  const [drawerOpen, setDrawerOpen] = useState(false);
  /** Put away on a wide screen, to give a wide page the room. */
  const [hidden, setHidden] = useState(false);

  // The company in the address, else the one the person works in.
  const company = useMemo(() => {
    const segment = pathname.split("/").filter(Boolean)[0] ?? "";
    const code = normalizeOrgCode(segment);
    const current =
      code && !isReservedOrgCode(code)
        ? companies.find((item) => normalizeOrgCode(item.code) === code)
        : undefined;
    return current ?? (companies.length === 1 ? companies[0]! : null);
  }, [pathname, companies]);

  const groups = useMemo(
    () => (company ? companyNav(company) : OUTSIDE_NAV),
    [company],
  );

  const section = searchParams.get("section") ?? "";
  const active = useMemo(() => {
    const fromPath = activeNav(groups, { pathname, section });
    const fromBack = declaredBack
      ? activeNav(groups, placeOf(declaredBack))
      : null;
    // A page outside any department (a leave request, a form) belongs where
    // it goes back to; so does a page inside one that names its section.
    if (!fromPath) return fromBack;
    if (!fromPath.child && fromBack?.item === fromPath.item) return fromBack;
    return fromPath;
  }, [groups, pathname, section, declaredBack]);

  const sidebar = (
    <Sidebar
      company={company}
      companies={companies}
      groups={groups}
      active={active}
      onNavigate={() => setDrawerOpen(false)}
    />
  );

  return (
    <div className="flex min-h-dvh flex-1">
      <aside
        className={[
          "sticky top-0 hidden h-dvh w-[var(--shell-side)] shrink-0 border-r border-line print:hidden",
          hidden ? "" : "lg:block",
        ].join(" ")}
      >
        {sidebar}
      </aside>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden">
          <button
            type="button"
            aria-label="Close the menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 cursor-default bg-slate-900/40"
          />
          <aside className="absolute top-0 bottom-0 left-0 w-[min(var(--shell-side),86vw)] shadow-2xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[var(--shell-top)] shrink-0 items-center gap-2 border-b border-line bg-white/95 px-3 backdrop-blur sm:gap-3 sm:px-5 print:hidden">
          <button
            type="button"
            aria-label="Menu"
            title="Menu"
            onClick={() => {
              // One button: the drawer on a phone, the sidebar on a wide screen.
              if (window.matchMedia("(min-width: 1024px)").matches) {
                setHidden((value) => !value);
              } else {
                setDrawerOpen(true);
              }
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f4f5fb] text-slate-600 transition hover:bg-primary-soft hover:text-primary"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="M4.5 7h15M4.5 12h10M4.5 17h15" />
            </svg>
          </button>
          <HeaderBack />
          <div className="min-w-0 flex-1">
            <HeaderTitle />
          </div>
          <div className="hidden md:block">
            <HeaderClock />
          </div>
          {company ? <TaskBell orgCode={company.code} /> : null}
          <UserMenu
            name={user.name}
            role={company?.role ?? "AlJazayeh Internal System"}
          />
        </header>

        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    </div>
  );
}
