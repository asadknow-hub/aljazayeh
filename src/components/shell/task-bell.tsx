"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDismiss } from "@/components/shell/use-dismiss";
import { getMyTasksAction } from "@/lib/tasks/actions";
import type { MyTask } from "@/lib/tasks/types";

/**
 * The bell in the top bar: how much is waiting on the person, wherever they
 * are in the system. It looks again each time they move to another page.
 */
export function TaskBell({ orgCode }: { orgCode: string }) {
  const pathname = usePathname();
  const [loaded, setLoaded] = useState<{
    code: string;
    tasks: MyTask[];
  } | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(rootRef, open, close);

  useEffect(() => {
    let live = true;
    getMyTasksAction(orgCode)
      .then((tasks) => {
        if (live) setLoaded({ code: orgCode, tasks });
      })
      // The bell is a convenience: the dashboard still lists everything.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [orgCode, pathname]);

  const tasks = loaded?.code === orgCode ? loaded.tasks : [];
  const count = tasks.length;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={
          count === 0
            ? "My tasks: nothing waiting"
            : `My tasks: ${count} waiting`
        }
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f5fb] text-slate-600 transition hover:bg-primary-soft hover:text-primary"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14l1.5-2Z" />
          <path d="M10 20.5c.5.6 1.2 1 2 1s1.5-.4 2-1" />
        </svg>
        {count > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-[#ff5c7a] px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-white">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full right-0 z-50 mt-3 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-line bg-white shadow-[0_18px_40px_-18px_rgba(46,38,97,0.45)]"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-display text-sm font-semibold text-slate-900">
              My tasks
            </p>
            <span className="chip bg-primary-soft text-primary">
              {count} waiting
            </span>
          </div>
          {count === 0 ? (
            <p className="px-4 py-5 text-sm text-slate-600">
              Nothing is waiting for you right now.
            </p>
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-auto">
              {tasks.slice(0, 6).map((task) => (
                <li key={task.href}>
                  <Link
                    href={task.href}
                    role="menuitem"
                    onClick={close}
                    className="block px-4 py-3 transition hover:bg-[#fafaff]"
                  >
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {task.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted">
                      {task.detail}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={`/${orgCode}`}
            role="menuitem"
            onClick={close}
            className="block border-t border-line px-4 py-2.5 text-center text-sm font-medium text-primary transition hover:bg-primary-soft"
          >
            {count > 6
              ? `See all ${count} on the dashboard`
              : "Open the dashboard"}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
