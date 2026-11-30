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

const cell = "border-b border-r border-slate-200 px-3 py-2";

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
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            All Logs
          </h2>
          <p className="mt-1 text-sm text-slate-600">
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

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-400 bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]">
        <table className="w-full min-w-[72rem] border-collapse text-left text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr className="bg-slate-100">
              {COLUMNS.map((column) => (
                <th
                  key={column}
                  className="border-r border-b border-slate-300 px-3 py-2 font-semibold text-slate-800 last:border-r-0"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  className="border-b border-slate-200 px-3 py-8 text-center text-sm text-slate-500"
                >
                  {initialLogs.length === 0
                    ? "No activity logged yet."
                    : "Nothing matches."}
                </td>
              </tr>
            ) : (
              logs.map((item, index) => (
                <tr
                  key={item.id}
                  className={index % 2 === 0 ? "bg-white" : "bg-slate-50/80"}
                >
                  <td className={`${cell} whitespace-nowrap text-slate-700`}>
                    {formatFriendlyDateTime(new Date(item.occurredAt))}
                  </td>
                  <td className={`${cell} whitespace-nowrap text-slate-900`}>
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
                  <td className={`${cell} whitespace-nowrap text-slate-700`}>
                    {activityCategoryLabel(item.category)}
                  </td>
                  <td
                    className={`${cell} whitespace-nowrap text-slate-700 capitalize`}
                  >
                    {item.action.replaceAll("_", " ")}
                  </td>
                  <td className={`${cell} text-slate-800`}>{item.summary}</td>
                  <td className={`${cell} max-w-[20rem] text-slate-600`}>
                    {item.details || "—"}
                  </td>
                  <td
                    className={`${cell} whitespace-nowrap text-slate-700 capitalize`}
                  >
                    {item.status ? item.status.replaceAll("_", " ") : "—"}
                  </td>
                  <td className={`${cell} whitespace-nowrap text-slate-700`}>
                    {activityDayCountLabel(item.dayCount)}
                  </td>
                  <td className="border-b border-slate-200 px-3 py-2 whitespace-nowrap text-slate-700">
                    {item.actorName || "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}
