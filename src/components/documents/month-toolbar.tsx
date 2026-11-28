"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePageTitle } from "@/components/providers/page-title-provider";

/**
 * Controls above a monthly register or report: back, which month, print.
 * Not printed.
 */
export function MonthToolbar({
  title,
  basePath,
  backHref,
  month,
}: {
  title: string;
  /** The page itself; the month is added as `?month=`. */
  basePath: string;
  backHref: string;
  month: string;
}) {
  usePageTitle(title);
  const router = useRouter();

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={backHref} className="btn btn-secondary">
          Back
        </Link>
        <input
          type="month"
          value={month}
          onChange={(event) => {
            if (event.target.value) {
              router.replace(`${basePath}?month=${event.target.value}`);
            }
          }}
          aria-label="Month"
          className="field"
        />
      </div>
      <button
        type="button"
        onClick={() => window.print()}
        className="btn btn-primary"
      >
        Print
      </button>
    </div>
  );
}
