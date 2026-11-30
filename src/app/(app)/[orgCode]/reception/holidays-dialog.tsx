"use client";

import { useEffect, useState, type FormEvent } from "react";
import { unwrap, type ActionResult } from "@/lib/actions/result";
import {
  addHolidayAction,
  listHolidaysAction,
  removeHolidayAction,
} from "@/lib/attendance/actions";
import type { CompanyHoliday } from "@/lib/attendance/types";
import { formatFriendlyDate } from "@/lib/datetime/format";

/**
 * The public holidays the company keeps. Nobody needs a mark on a holiday:
 * it counts as a day off for everyone, unless someone is marked as having
 * worked.
 */
export function HolidaysDialog({
  orgCode,
  year: startYear,
  onClose,
}: {
  orgCode: string;
  year: string;
  onClose: () => void;
}) {
  const [year, setYear] = useState(startYear);
  const [holidays, setHolidays] = useState<CompanyHoliday[] | null>(null);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let current = true;
    unwrap(listHolidaysAction(orgCode, year))
      .then((list) => {
        if (current) setHolidays(list);
      })
      .catch(() => {
        if (current) setHolidays([]);
      });
    return () => {
      current = false;
    };
  }, [orgCode, year]);

  async function run(work: () => Promise<ActionResult<CompanyHoliday[]>>) {
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      setHolidays(await unwrap(work()));
      setDate("");
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  function add(event: FormEvent) {
    event.preventDefault();
    // Shown for the year the new holiday falls in.
    if (date) setYear(date.slice(0, 4));
    void run(() => addHolidayAction(orgCode, { date, name }));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="holidays-title"
        className="card flex max-h-[90vh] w-full max-w-lg flex-col shadow-lg"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
          <h3
            id="holidays-title"
            className="font-display text-base font-semibold text-slate-900"
          >
            Public holidays
          </h3>
          <input
            type="number"
            aria-label="Year"
            min={2000}
            max={2100}
            value={year}
            onChange={(event) => {
              if (/^\d{4}$/.test(event.target.value)) {
                setHolidays(null);
                setYear(event.target.value);
              }
            }}
            className="field w-24 !py-1"
          />
        </div>

        <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-5">
          <p className="text-sm text-slate-600">
            On a public holiday nobody needs a mark; it counts as a day off for
            everyone. Someone who works that day is marked present as usual.
          </p>
          {holidays === null ? (
            <p className="mt-3 text-sm text-slate-500">Loading…</p>
          ) : holidays.length === 0 ? (
            <p className="mt-3 text-sm text-slate-600">
              No holidays entered for {year}.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200">
              {holidays.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 break-words">
                    <span className="font-medium text-slate-900">
                      {formatFriendlyDate(item.date)}
                    </span>{" "}
                    · {item.name}
                  </span>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={pending}
                    onClick={() =>
                      void run(() => removeHolidayAction(orgCode, item.id))
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={add}
            className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-[11rem_minmax(0,1fr)]"
          >
            <label className="flex flex-col gap-1.5">
              <span className="field-label">Day</span>
              <input
                type="date"
                required
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="field"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="field-label">Holiday</span>
              <input
                required
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="National Day"
                className="field"
              />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-red-700 sm:col-span-2">
                {error}
              </p>
            ) : null}
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={pending}
              >
                Add holiday
              </button>
            </div>
          </form>
        </div>

        <div className="flex shrink-0 justify-end border-t border-slate-200 px-4 py-3 sm:px-5">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
