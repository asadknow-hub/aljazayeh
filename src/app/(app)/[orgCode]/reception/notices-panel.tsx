import Link from "next/link";
import { formatFriendlyDate } from "@/lib/datetime/format";
import {
  NOTICE_KINDS,
  type NoticeStatus,
  type NoticeView,
} from "@/lib/notices/types";

const TONE: Record<NoticeStatus, string> = {
  pending: "bg-violet-50 text-violet-800",
  rejected: "bg-red-50 text-red-800",
  ready: "bg-amber-50 text-amber-900",
  delivered: "bg-emerald-50 text-emerald-800",
  withdrawn: "bg-slate-100 text-slate-600",
};

/**
 * Notices and warnings. The owners write them and name who signs; once
 * everyone has signed they are here for Reception to hand to the employee.
 */
export function NoticesPanel({
  orgCode,
  notices,
  canIssue,
}: {
  orgCode: string;
  notices: NoticeView[];
  /** The signed-in person may write one. */
  canIssue: boolean;
}) {
  const toHandOver = notices.filter((item) => item.status === "ready").length;

  return (
    <div className="w-full max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Notices and warnings
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {canIssue
              ? "Write a notice or warning for an employee and name who signs it. Once everyone has signed, Reception hands it over."
              : "Signed notices and warnings for Reception to hand to the employee, and the ones already handed over."}
          </p>
        </div>
        {canIssue ? (
          <Link href={`/${orgCode}/notices/new`} className="btn btn-primary">
            New notice or warning
          </Link>
        ) : null}
      </div>

      {toHandOver > 0 ? (
        <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {toHandOver} {toHandOver === 1 ? "is" : "are"} signed and waiting to
          be handed over.
        </p>
      ) : null}

      <div className="card mt-4">
        {notices.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">
            {canIssue ? "None issued yet." : "Nothing to hand over."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {notices.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/${orgCode}/notices/${item.id}`}
                  className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3 transition hover:bg-slate-50 sm:px-5"
                >
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="block text-sm font-medium break-words text-slate-900">
                      {item.staffName}
                      {item.staffJobTitle ? (
                        <span className="font-normal text-slate-500">
                          {" "}
                          · {item.staffJobTitle}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-sm break-words text-slate-600">
                      {NOTICE_KINDS.find((kind) => kind.key === item.kind)
                        ?.label ?? "Notice"}
                      : {item.subject}
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {item.referenceNo} ·{" "}
                      {formatFriendlyDate(new Date(item.createdAt))}
                      {item.issuedByName ? ` · by ${item.issuedByName}` : ""}
                    </span>
                  </span>
                  <span className={`chip ${TONE[item.status]}`}>
                    {item.state}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
