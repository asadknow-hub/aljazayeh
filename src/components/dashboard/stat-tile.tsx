import Link from "next/link";
import type { ReactNode } from "react";

const TONES = {
  violet: "bg-[#f1efff] text-[#6a5af9]",
  teal: "bg-[#e6f7f1] text-[#12a67a]",
  amber: "bg-[#fff4e5] text-[#d97a06]",
  rose: "bg-[#ffecef] text-[#e5486a]",
  sky: "bg-[#e8f3ff] text-[#2f7fe0]",
} as const;

/**
 * One figure on a dashboard: what it counts, the number, and a line under it.
 * With `href` the whole tile leads to where that number comes from.
 */
export function StatTile({
  label,
  value,
  note,
  tone,
  icon,
  href,
}: {
  label: string;
  value: string;
  note?: ReactNode;
  tone: keyof typeof TONES;
  icon: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <span
        aria-hidden="true"
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${TONES[tone]}`}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] leading-5 text-muted">
          {label}
        </span>
        <span className="block truncate font-display text-2xl leading-8 font-semibold text-slate-900 tabular-nums">
          {value}
        </span>
        {note ? (
          <span className="mt-0.5 block truncate text-xs text-slate-500">
            {note}
          </span>
        ) : null}
      </span>
    </>
  );
  const className =
    "card flex min-w-0 items-center gap-4 px-4 py-4 sm:px-5 transition";
  return href ? (
    <Link
      href={href}
      className={`${className} hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-18px_rgba(46,38,97,0.4)]`}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** A small drawing for a stat tile. */
export function TileIcon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={d} />
    </svg>
  );
}
