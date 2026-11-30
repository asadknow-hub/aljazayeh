"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { PlusIcon } from "@/components/ui/icons";
import { unwrap } from "@/lib/actions/result";
import {
  formatFormDate,
  formatFriendlyDate,
  formatLeavePeriod,
} from "@/lib/datetime/format";
import { useServerState } from "@/lib/react/use-server-state";
import type { StaffOption } from "@/lib/staff/types";
import { confirmLeaveReturnAction } from "@/lib/vacation/actions";
import {
  awaitsReturn,
  filterVacationsByList,
  leaveTypeLabel,
  vacationStatusLabel,
  type LeaveBalanceRow,
  type VacationListFilter,
  type VacationRequestView,
} from "@/lib/vacation/types";

type View = VacationListFilter | "balances";

const FILTERS: { key: View; label: string; empty: string }[] = [
  { key: "active", label: "Active", empty: "No active leave right now." },
  { key: "completed", label: "Completed", empty: "No completed leave yet." },
  { key: "rejected", label: "Rejected", empty: "No rejected requests." },
  {
    key: "balances",
    label: "Balances",
    empty: "Nobody on the staff list yet.",
  },
];

/** How a confirmed return is described: on time, early or late. */
function returnText(item: VacationRequestView): string {
  if (!item.returnedOn) return "";
  const back = `Back ${formatFormDate(item.returnedOn)}`;
  if (item.daysLate > 0) {
    return `${back} · ${item.daysLate} ${item.daysLate === 1 ? "day" : "days"} late`;
  }
  return item.returnedOn < item.returnDate ? `${back} · early` : back;
}

/** Someone whose leave has ended: Reception says when they were back. */
function ConfirmReturn({
  orgCode,
  item,
  today,
  onDone,
}: {
  orgCode: string;
  item: VacationRequestView;
  today: string;
  onDone: (updated: VacationRequestView) => void;
}) {
  const { showToast } = useToast();
  const [returnedOn, setReturnedOn] = useState(
    item.returnDate <= today ? item.returnDate : today,
  );
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const updated = await unwrap(
        confirmLeaveReturnAction(orgCode, item.id, { returnedOn, note }),
      );
      showToast(
        updated.daysLate > 0
          ? `Back ${updated.daysLate} ${updated.daysLate === 1 ? "day" : "days"} late`
          : "Return confirmed",
      );
      onDone(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={confirm}
      className="flex flex-wrap items-end gap-2 px-4 py-3 sm:px-5"
    >
      <p className="min-w-0 flex-1 basis-56 text-sm">
        <span className="font-medium text-slate-900">{item.staffName}</span>{" "}
        <span className="text-slate-600">
          was due back {formatFriendlyDate(item.returnDate)}
        </span>
      </p>
      <label className="flex flex-col gap-1">
        <span className="field-label">Back on duty</span>
        <input
          type="date"
          required
          max={today}
          min={item.startDate}
          value={returnedOn}
          onChange={(event) => setReturnedOn(event.target.value)}
          aria-label={`Day ${item.staffName} was back on duty`}
          className="field !py-1"
        />
      </label>
      <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1">
        <span className="field-label">Note (optional)</span>
        <input
          value={note}
          maxLength={300}
          onChange={(event) => setNote(event.target.value)}
          className="field !py-1"
        />
      </label>
      <button type="submit" className="btn btn-go btn-sm" disabled={pending}>
        Confirm return
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Reception → Vacation: raise leave requests and follow their approval,
 * confirm when people are back, and see what leave everyone has in hand.
 */
export function LeavePanel({
  orgCode,
  today,
  staffOptions,
  requests: initialRequests,
  balances,
}: {
  orgCode: string;
  today: string;
  staffOptions: StaffOption[];
  requests: VacationRequestView[];
  /** Everyone's annual leave: earned, taken and in hand today. */
  balances: LeaveBalanceRow[];
}) {
  const router = useRouter();
  const [requests, setRequests] = useServerState(initialRequests);
  const [filter, setFilter] = useState<View>("active");

  const visible = useMemo(
    () =>
      filter === "balances"
        ? []
        : filterVacationsByList(requests, filter, today),
    [requests, filter, today],
  );
  const dueBack = requests.filter((item) => awaitsReturn(item, today));
  const hasStaff = staffOptions.some((item) => item.status === "active");

  return (
    <div className="w-full max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Vacation
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Raise a leave request for an employee, follow its approval, and
            confirm the day they are back.
          </p>
        </div>
        {hasStaff ? (
          <Link href={`/${orgCode}/leave/new`} className="btn btn-primary">
            <PlusIcon />
            New leave request
          </Link>
        ) : null}
      </div>

      {dueBack.length > 0 ? (
        <section className="card mt-4 !border-amber-300 !bg-amber-50">
          <h3 className="border-b border-amber-200 px-4 py-2.5 text-sm font-semibold text-amber-900 sm:px-5">
            Due back from leave: confirm the day they returned
          </h3>
          <div className="divide-y divide-amber-200">
            {dueBack.map((item) => (
              <ConfirmReturn
                key={item.id}
                orgCode={orgCode}
                item={item}
                today={today}
                onDone={(updated) => {
                  setRequests((current) =>
                    current.map((request) =>
                      request.id === updated.id ? updated : request,
                    ),
                  );
                  router.refresh();
                }}
              />
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={filter === item.key}
            onClick={() => setFilter(item.key)}
            className={[
              "rounded-lg border px-3 py-1.5 text-sm font-medium transition",
              filter === item.key
                ? "border-primary bg-primary text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
            ].join(" ")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filter === "balances" ? (
        <div className="card mt-4 overflow-x-auto">
          {balances.length === 0 ? (
            <p className="px-4 py-5 text-sm text-slate-600 sm:px-5">
              Nobody on the staff list yet.
            </p>
          ) : (
            <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs tracking-wide text-slate-500 uppercase">
                  <th className="px-4 py-2.5 font-semibold sm:px-5">
                    Employee
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Counted from</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Brought forward
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Earned
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Taken
                  </th>
                  <th className="px-4 py-2.5 text-right font-semibold sm:px-5">
                    In hand
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {balances.map((row) => (
                  <tr key={row.staffId}>
                    <td className="px-4 py-2 sm:px-5">
                      <span className="font-medium text-slate-900">
                        {row.fullName}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">
                        {row.employeeCode}
                      </span>
                    </td>
                    {row.balance === null ? (
                      <td colSpan={5} className="px-3 py-2 text-slate-500">
                        No joining date on the staff record, so it cannot be
                        worked out.
                      </td>
                    ) : (
                      <>
                        <td className="px-3 py-2 text-slate-700">
                          {formatFormDate(row.from)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {row.opening || ""}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {row.earned}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">
                          {row.taken || ""}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-semibold tabular-nums sm:px-5 ${
                            row.balance < 0 ? "text-red-700" : "text-slate-900"
                          }`}
                        >
                          {row.balance}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 sm:px-5">
            Days of annual leave in hand today. Leave is earned day by day from
            the joining date, or from the day a balance was brought forward on
            the staff record. Approved annual leave is taken off; other kinds of
            leave are not.
          </p>
        </div>
      ) : (
        <div className="card mt-4">
          {visible.length === 0 ? (
            <p className="px-4 py-5 text-sm text-slate-600 sm:px-5">
              {FILTERS.find((item) => item.key === filter)!.empty}
            </p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {visible.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/${orgCode}/leave/${item.id}`}
                    className="flex flex-col gap-1 px-4 py-3 transition hover:bg-slate-50 sm:flex-row sm:items-start sm:justify-between sm:px-5"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-slate-900">
                        {item.staffName}
                        {item.staffJobTitle ? ` · ${item.staffJobTitle}` : ""}
                      </span>
                      <span className="mt-0.5 block text-sm text-slate-600">
                        {leaveTypeLabel(item.leaveType)} ·{" "}
                        {formatLeavePeriod(
                          item.startDate,
                          item.endDate,
                          item.dayCount,
                        )}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-xs font-medium ${
                        item.daysLate > 0 ? "text-red-700" : "text-slate-700"
                      }`}
                    >
                      {item.returnedOn
                        ? returnText(item)
                        : awaitsReturn(item, today)
                          ? "Return not confirmed"
                          : filter === "completed"
                            ? "Completed"
                            : vacationStatusLabel(item.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!hasStaff ? (
        <p className="mt-4 text-sm text-slate-600">
          Add staff members first before raising a leave request.
        </p>
      ) : null}
    </div>
  );
}
