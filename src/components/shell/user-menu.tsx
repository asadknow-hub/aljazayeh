"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { logout } from "@/app/login/actions";
import { initialsOf } from "@/lib/text/initials";
import { useDismiss } from "@/components/shell/use-dismiss";

/** The signed-in person at the right of the top bar: account and sign out. */
export function UserMenu({ name, role }: { name: string; role: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Profile menu"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2.5 rounded-full py-1 pr-1 pl-1 text-left transition hover:bg-[#f4f5fb] sm:pr-3"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#ff8a5c] to-[#ff5c7a] text-xs font-semibold text-white">
          {initialsOf(name)}
        </span>
        <span className="hidden min-w-0 sm:block">
          <span className="block max-w-[10rem] truncate text-sm leading-4 font-semibold text-slate-900">
            {name}
          </span>
          <span className="mt-0.5 block max-w-[10rem] truncate text-[11px] leading-4 text-muted">
            {role}
          </span>
        </span>
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className="hidden h-4 w-4 shrink-0 text-muted sm:block"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="m6 8 4 4 4-4" />
        </svg>
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full right-0 z-50 mt-3 w-52 overflow-hidden rounded-xl border border-line bg-white p-1.5 shadow-[0_18px_40px_-18px_rgba(46,38,97,0.45)]"
        >
          <div className="px-2.5 pt-1.5 pb-2 sm:hidden">
            <p className="truncate text-sm font-semibold text-slate-900">
              {name}
            </p>
            <p className="truncate text-[11px] text-muted">{role}</p>
          </div>
          <Link
            href="/settings"
            role="menuitem"
            onClick={close}
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-slate-700 transition hover:bg-primary-soft hover:text-primary"
          >
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              className="h-[1.125rem] w-[1.125rem]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <circle cx="12" cy="8.2" r="3.7" />
              <path d="M4.8 20c1.3-3.3 4-5 7.2-5s5.9 1.7 7.2 5" />
            </svg>
            Account
          </Link>
          <form action={logout}>
            <button
              type="submit"
              role="menuitem"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-slate-700 transition hover:bg-[#fff0f1] hover:text-[#d92d45]"
            >
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="h-[1.125rem] w-[1.125rem]"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14 4.5h3.5c.8 0 1.5.7 1.5 1.5v12c0 .8-.7 1.5-1.5 1.5H14" />
                <path d="M10.5 8 6.5 12l4 4M6.5 12H15" />
              </svg>
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
