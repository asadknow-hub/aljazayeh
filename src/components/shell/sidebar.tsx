"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { NavIcon } from "@/components/shell/nav-icons";
import { useDismiss } from "@/components/shell/use-dismiss";
import { companyPath } from "@/lib/org/code";
import { initialsOf } from "@/lib/text/initials";
import type { NavChild, NavGroup, NavItem } from "@/lib/shell/nav";
import type { ShellCompany } from "@/lib/shell/types";

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m8 5 5 5-5 5" />
    </svg>
  );
}

/** The company at the top of the sidebar; with several, it switches. */
function CompanyBrand({
  company,
  companies,
  onNavigate,
}: {
  company: ShellCompany | null;
  companies: ShellCompany[];
  onNavigate: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  const mark = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[#9a6bff] font-display text-sm font-semibold text-white shadow-[0_6px_14px_-6px_rgba(106,90,249,0.7)]">
      {initialsOf(company?.name ?? "AlJazayeh")}
    </span>
  );
  const name = (
    <span className="min-w-0 flex-1 text-left">
      <span className="line-clamp-2 font-display text-sm leading-[1.125rem] font-semibold break-words text-slate-900">
        {company?.name ?? "AlJazayeh"}
      </span>
      {company ? null : (
        <span className="block truncate text-[11px] leading-4 text-muted">
          Select a company
        </span>
      )}
    </span>
  );

  if (!company || companies.length < 2) {
    return (
      <Link
        href={company ? companyPath(company.code) : "/"}
        onClick={onNavigate}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        {mark}
        {name}
      </Link>
    );
  }

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Change company"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-3"
      >
        {mark}
        {name}
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-muted"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 8 4-4 4 4M6 12l4 4 4-4" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full right-0 left-0 z-50 mt-3 overflow-hidden rounded-xl border border-line bg-white shadow-[0_18px_40px_-18px_rgba(46,38,97,0.45)]"
        >
          <p className="px-3 pt-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
            Companies
          </p>
          <div className="max-h-64 overflow-auto px-1.5 pb-1.5">
            {companies.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate();
                  router.push(companyPath(item.code));
                }}
                className={[
                  "flex w-full flex-col items-start rounded-lg px-2.5 py-2 text-left transition",
                  item.id === company.id
                    ? "bg-primary-soft"
                    : "hover:bg-slate-50",
                ].join(" ")}
              >
                <span className="w-full truncate text-sm font-medium text-slate-900">
                  {item.name}
                </span>
                <span className="text-[11px] text-muted">{item.role}</span>
              </button>
            ))}
          </div>
          <Link
            href="/"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate();
            }}
            className="block border-t border-line px-4 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50"
          >
            All companies
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function ChildLink({
  item,
  child,
  active,
  onNavigate,
}: {
  item: NavItem;
  child: NavChild;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={child.href}
      aria-current={active ? "page" : undefined}
      onClick={(event) => {
        onNavigate();
        // Already on that page: its sections change without loading it again.
        if (
          window.location.pathname === item.path &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey
        ) {
          event.preventDefault();
          window.history.pushState(null, "", child.href);
          window.scrollTo({ top: 0 });
        }
      }}
      className={[
        "relative flex items-center gap-2.5 rounded-lg py-[0.4375rem] pr-2 pl-3 text-[13px] leading-5 transition-colors",
        active
          ? "font-semibold text-primary"
          : "text-slate-500 hover:text-slate-900",
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={[
          "h-1.5 w-1.5 shrink-0 rounded-full transition-colors",
          active ? "bg-primary" : "bg-slate-300",
        ].join(" ")}
      />
      <span className="min-w-0 truncate">{child.label}</span>
    </Link>
  );
}

/**
 * The sidebar: the company at the top, then everything the person may open
 * in it. A department opens out into its sections.
 */
export function Sidebar({
  company,
  companies,
  groups,
  active,
  onNavigate,
}: {
  company: ShellCompany | null;
  companies: ShellCompany[];
  groups: NavGroup[];
  /** The item, and its section, that the page on screen belongs to. */
  active: { item: string; child: string } | null;
  /** Something was chosen: a phone closes the drawer. */
  onNavigate: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex h-[var(--shell-top)] shrink-0 items-center gap-2 border-b border-line px-4">
        <CompanyBrand
          company={company}
          companies={companies}
          onNavigate={onNavigate}
        />
      </div>

      <nav
        aria-label="Main"
        className="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-6"
      >
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pt-5 pb-2 text-[11px] font-semibold tracking-[0.1em] text-muted uppercase">
              {group.label}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const here = active?.item === item.key;
                const open = here && item.children.length > 0;
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={
                        here && item.children.length === 0 ? "page" : undefined
                      }
                      className={[
                        "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                        here
                          ? "bg-primary-soft text-primary"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                      ].join(" ")}
                    >
                      {here ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 bottom-2 -left-3 w-1 rounded-r-full bg-primary"
                        />
                      ) : null}
                      <NavIcon name={item.icon} className="h-5 w-5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      {item.children.length > 0 ? (
                        <Chevron open={open} />
                      ) : null}
                    </Link>
                    {open ? (
                      <ul className="mt-1 mb-1.5 ml-[1.375rem] flex flex-col border-l border-line pl-2.5">
                        {item.children.map((child) => (
                          <li key={child.key}>
                            <ChildLink
                              item={item}
                              child={child}
                              active={active?.child === child.key}
                              onNavigate={onNavigate}
                            />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}
