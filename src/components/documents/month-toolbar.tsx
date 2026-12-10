"use client";

import { useRouter } from "next/navigation";
import {
  useBackTarget,
  usePageTitle,
} from "@/components/providers/page-title-provider";
import { PrinterIcon } from "@/components/ui/icons";

/**
 * Controls above a monthly register or report: which month, and print. The
 * top bar's back button leads to the list it belongs to. Not printed.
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
  useBackTarget(backHref);
  const router = useRouter();

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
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
        <PrinterIcon />
        Print
      </button>
    </div>
  );
}
