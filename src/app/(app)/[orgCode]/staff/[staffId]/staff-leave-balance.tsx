"use client";

import { useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { unwrap } from "@/lib/actions/result";
import { formatFormDate } from "@/lib/datetime/format";
import { setLeaveOpeningAction } from "@/lib/vacation/actions";
import type { LeaveBalanceRow } from "@/lib/vacation/types";

/**
 * What annual leave a person has in hand, and the balance they brought
 * forward from before the system kept count.
 */
export function StaffLeaveBalance({
  orgCode,
  initialBalance,
  today,
}: {
  orgCode: string;
  initialBalance: LeaveBalanceRow;
  today: string;
}) {
  const { showToast } = useToast();
  const [row, setRow] = useState(initialBalance);
  // A balance was brought forward if the count does not start at joining.
  const broughtForward = Boolean(row.from) && row.from !== row.joinedOn;
  const [days, setDays] = useState(broughtForward ? String(row.opening) : "");
  const [asOf, setAsOf] = useState(broughtForward ? row.from : "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function save(next: { balance: string; asOf: string }) {
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const updated = await unwrap(
        setLeaveOpeningAction(orgCode, row.staffId, next),
      );
      setRow(updated);
      setDays(next.asOf ? String(updated.opening) : "");
      setAsOf(next.asOf);
      showToast("Leave balance saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
      <div>
        <p className="text-sm font-semibold text-slate-900">
          Annual leave in hand
        </p>
        {row.balance === null ? (
          <p className="mt-1 text-sm text-slate-600">
            It cannot be worked out yet: enter the joining date on the profile,
            or bring a balance forward below.
          </p>
        ) : (
          <p className="mt-1 text-sm text-slate-700">
            <span
              className={`font-display text-2xl font-semibold ${
                row.balance < 0 ? "text-red-700" : "text-slate-900"
              }`}
            >
              {row.balance}
            </span>{" "}
            days today: {row.earned} earned since {formatFormDate(row.from)}
            {row.opening ? `, ${row.opening} brought forward` : ""}
            {row.taken ? `, ${row.taken} taken` : ""}.
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="field-label">Balance brought forward (days)</span>
          <input
            inputMode="decimal"
            value={days}
            disabled={pending}
            onChange={(event) => setDays(event.target.value)}
            className="field w-40"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="field-label">In hand on</span>
          <input
            type="date"
            max={today}
            value={asOf}
            disabled={pending}
            onChange={(event) => setAsOf(event.target.value)}
            className="field"
          />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending}
          onClick={() => void save({ balance: days, asOf })}
        >
          Save balance
        </button>
        {broughtForward ? (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={pending}
            onClick={() => void save({ balance: "0", asOf: "" })}
          >
            Count from joining instead
          </button>
        ) : null}
      </div>
      <p className="text-xs text-slate-500">
        Use this for leave the person had in hand before the system kept count:
        the days, and the day they were counted on. Leave is earned from that
        day; without it, from the joining date.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
