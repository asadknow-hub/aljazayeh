"use client";

import { useMemo, useState } from "react";
import { usePageTitle } from "@/components/providers/page-title-provider";
import {
  ACTIVITY_CATEGORIES,
  activityCategoryLabel,
  activityDayCountLabel,
  type StaffActivityLogView,
} from "@/lib/activity/types";
import { formatFriendlyDateTime } from "@/lib/datetime/format";

type AllLogsClientProps = {
  org: { id: string; name: string; code: string };
  initialLogs: StaffActivityLogView[];
};

const COLUMNS = [
  "Date / Time",
  "About",
  "Category",
  "Action",
  "Summary",
  "Details",
  "Status",
  "Days",
  "Done by",
] as const;

/**
 * Everything that was done in the company, newest first: staff records,
 * attendance corrections, leave, visitors and the signed forms, each with
 * who did it.
 */
export function AllLogsClient({ org, initialLogs }: AllLogsClientProps) {
  usePageTitle("All Logs");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");

  const logs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialLogs.filter(
      (item) =>
        (!category || item.category === category) &&
        (!q ||
          [
            item.staffName,
            item.summary,
            item.details,
            item.actorName,
            item.action,
          ].some((text) => text.toLowerCase().includes(q))),
    );
  }, [initialLogs, query, category]);

  return (
    <main className="flex min-h-0 flex-1 flex-col p-4 sm:p-6">
      <div className="page-head mb-4 items-end">
        <div className="min-w-0">
          <h2 className="page-title">All Logs</h2>
          <p className="page-sub">
            What was done in {org.name}, by whom and when: staff records,
            attendance corrections, leave, visitors, courier and documents,
            forms and notices.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Show"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="field"
          >
            <option value="">Everything</option>
            {ACTIVITY_CATEGORIES.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, summary, who did it…"
            className="field w-64 max-w-full"
          />
        </div>
      </div>

      <div className="card min-h-0 flex-1 overflow-auto">
        <table className="table min-w-[72rem] text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr>
              {COLUMNS.map((column) => (
                <th key={column}>{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  className="py-8 text-center text-sm text-slate-500"
                >
                  {initialLogs.length === 0
                    ? "No activity logged yet."
                    : "Nothing matches."}
                </td>
              </tr>
            ) : (
              logs.map((item) => (
                <tr key={item.id} className="align-top">
                  <td className="whitespace-nowrap">
                    {formatFriendlyDateTime(new Date(item.occurredAt))}
                  </td>
                  <td className="whitespace-nowrap text-slate-900">
                    {item.staffName ? (
                      <>
                        <span className="font-medium">{item.staffName}</span>
                        {item.staffJobTitle ? (
                          <span className="text-slate-500">
                            {" "}
                            · {item.staffJobTitle}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    {activityCategoryLabel(item.category)}
                  </td>
                  <td className="whitespace-nowrap capitalize">
                    {item.action.replaceAll("_", " ")}
                  </td>
                  <td className="min-w-[14rem] text-slate-800">
                    {item.summary}
                  </td>
                  <td className="max-w-[22rem] min-w-[14rem] text-slate-600">
                    {item.details || "—"}
                  </td>
                  <td className="whitespace-nowrap capitalize">
                    {item.status ? item.status.replaceAll("_", " ") : "—"}
                  </td>
                  <td className="whitespace-nowrap">
                    {activityDayCountLabel(item.dayCount)}
                  </td>
                  <td className="whitespace-nowrap">{item.actorName || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
