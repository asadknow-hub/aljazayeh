"use client";

import { useRouter } from "next/navigation";
import {
  useBackTarget,
  usePageTitle,
} from "@/components/providers/page-title-provider";
import { PrinterIcon } from "@/components/ui/icons";
import {
  ATTENDANCE_GROUPS,
  type AttendanceGroup,
} from "@/lib/attendance/types";

/** Controls above the attendance sheet. Not printed. */
export function SheetToolbar({
  basePath,
  backHref,
  month,
  group,
}: {
  basePath: string;
  backHref: string;
  month: string;
  group: AttendanceGroup;
}) {
  usePageTitle("Attendance Sheet");
  useBackTarget(backHref);
  const router = useRouter();

  const go = (next: { month?: string; group?: AttendanceGroup }) =>
    router.replace(
      `${basePath}?month=${next.month ?? month}&group=${next.group ?? group}`,
    );

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="month"
          value={month}
          onChange={(event) => {
            if (event.target.value) go({ month: event.target.value });
          }}
          aria-label="Month"
          className="field"
        />
        <div className="seg">
          {ATTENDANCE_GROUPS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={item.key === group}
              onClick={() => go({ group: item.key })}
            >
              {item.label}
            </button>
          ))}
        </div>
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
