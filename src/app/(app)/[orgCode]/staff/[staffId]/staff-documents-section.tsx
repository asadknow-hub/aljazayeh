"use client";

import { useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { unwrap } from "@/lib/actions/result";
import { daysInclusive } from "@/lib/datetime/calendar";
import { saveStaffDocumentsAction } from "@/lib/staff/actions";
import {
  DOCUMENT_REMINDER_DAYS,
  DOCUMENT_URGENT_DAYS,
  expiryText,
  staffDocumentLabel,
  type StaffDocument,
} from "@/lib/staff/documents";

/** Days until a date; negative once it has passed. */
function daysLeft(today: string, date: string): number {
  return date >= today
    ? daysInclusive(today, date) - 1
    : -(daysInclusive(date, today) - 1);
}

/**
 * An employee's papers that run out, with the day each expires. Saved on
 * its own, apart from the rest of the record.
 */
export function StaffDocumentsSection({
  orgCode,
  staffId,
  initialDocuments,
  today,
}: {
  orgCode: string;
  staffId: string;
  initialDocuments: StaffDocument[];
  /** Today's date in Dubai. */
  today: string;
}) {
  const { showToast } = useToast();
  const [saved, setSaved] = useState(initialDocuments);
  const [documents, setDocuments] = useState(initialDocuments);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const dirty = JSON.stringify(documents) !== JSON.stringify(saved);

  const set = (kind: string, patch: Partial<StaffDocument>) =>
    setDocuments((current) =>
      current.map((item) => (item.kind === kind ? { ...item, ...patch } : item)),
    );

  async function save() {
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const next = await unwrap(
        saveStaffDocumentsAction(orgCode, staffId, documents),
      );
      setSaved(next);
      setDocuments(next);
      showToast("Documents saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
      <ul className="flex flex-col gap-3">
        {documents.map((item) => {
          const left = item.expiresOn ? daysLeft(today, item.expiresOn) : null;
          return (
            <li
              key={item.kind}
              className="grid grid-cols-1 gap-x-3 gap-y-1.5 rounded-lg border border-slate-200 px-3 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_11rem]"
            >
              <p className="self-center text-sm font-semibold text-slate-900">
                {staffDocumentLabel(item.kind)}
              </p>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="field-label">Number</span>
                <input
                  value={item.number}
                  maxLength={60}
                  disabled={pending}
                  onChange={(event) =>
                    set(item.kind, { number: event.target.value })
                  }
                  className="field w-full"
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="field-label">Expires on</span>
                <input
                  type="date"
                  value={item.expiresOn}
                  disabled={pending}
                  onChange={(event) =>
                    set(item.kind, { expiresOn: event.target.value })
                  }
                  className="field w-full"
                />
              </label>
              {left !== null && left <= DOCUMENT_REMINDER_DAYS ? (
                <p
                  className={`text-sm font-medium sm:col-span-3 ${
                    left <= DOCUMENT_URGENT_DAYS
                      ? "text-red-700"
                      : "text-amber-800"
                  }`}
                >
                  {staffDocumentLabel(item.kind)} {expiryText(left)}.
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-slate-600">
        A paper that runs out within {DOCUMENT_REMINDER_DAYS} days is pointed
        out here, on the Staff page and on Reception&apos;s Today.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={pending || !dirty}
          onClick={() => void save()}
        >
          {pending ? "Saving…" : "Save documents"}
        </button>
        {dirty ? (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={pending}
            onClick={() => setDocuments(saved)}
          >
            Discard
          </button>
        ) : null}
      </div>
    </div>
  );
}
