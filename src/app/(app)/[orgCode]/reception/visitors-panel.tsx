"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { unwrap } from "@/lib/actions/result";
import {
  appDateValue,
  appTimeValue,
  formatFriendlyDateTime,
} from "@/lib/datetime/format";
import { useServerState } from "@/lib/react/use-server-state";
import {
  createVisitorLogAction,
  removeVisitorLogAction,
  updateVisitorLogAction,
} from "@/lib/visitors/actions";
import {
  VISITOR_KINDS,
  VISITOR_PURPOSES,
  visitorPurposeLabel,
  type VisitorLogInput,
  type VisitorLogView,
  type VisitorPurpose,
} from "@/lib/visitors/types";

type VisitorsPanelProps = {
  orgCode: string;
  initialVisitors: VisitorLogView[];
  /** Names offered for "came to see". */
  staffNames: string[];
};

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "month", label: "This month" },
  { key: "all", label: "All" },
] as const;
type Period = (typeof PERIODS)[number]["key"];

function emptyForm(): VisitorLogInput {
  const now = new Date();
  return {
    kind: "visit",
    fullName: "",
    company: "",
    phone: "",
    toSee: "",
    visitDate: appDateValue(now),
    visitTime: appTimeValue(now),
    purpose: "inquiry",
    notes: "",
  };
}

function formOf(visitor: VisitorLogView): VisitorLogInput {
  const at = new Date(visitor.visitedAt);
  return {
    kind: visitor.kind,
    fullName: visitor.fullName,
    company: visitor.company,
    phone: visitor.phone,
    toSee: visitor.toSee,
    visitDate: appDateValue(at),
    visitTime: appTimeValue(at),
    purpose: visitor.purpose,
    notes: visitor.notes,
  };
}

/** What became of the inquiry an entry started; a link for who may open it. */
function InquiryState({ visitor }: { visitor: VisitorLogView }) {
  const { inquiry } = visitor;
  if (!inquiry) return null;
  const text = (
    <>
      <span className="font-mono">{inquiry.number}</span> · {inquiry.state}
    </>
  );
  const tone = inquiry.open
    ? "bg-emerald-50 text-emerald-800"
    : "bg-slate-100 text-slate-700";
  return inquiry.href ? (
    <Link
      href={inquiry.href}
      className={`chip ${tone} max-w-full !whitespace-normal hover:underline`}
    >
      {text}
    </Link>
  ) : (
    <span className={`chip ${tone} max-w-full !whitespace-normal`}>{text}</span>
  );
}

/**
 * The register of everyone who came to the door or called: logged as they
 * come, corrected if something was typed wrong, searched, and printed by
 * the month.
 */
export function VisitorsPanel({
  orgCode,
  initialVisitors,
  staffNames,
}: VisitorsPanelProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [visitors, setVisitors] = useServerState(initialVisitors);
  /** The entry being changed, "new" while one is being logged. */
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<VisitorLogInput>(emptyForm);
  const [removing, setRemoving] = useState<VisitorLogView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<Period>("month");

  const today = appDateValue();
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visitors.filter((item) => {
      const day = appDateValue(new Date(item.visitedAt));
      if (period === "today" && day !== today) return false;
      if (period === "month" && day.slice(0, 7) !== today.slice(0, 7)) {
        return false;
      }
      return (
        !q ||
        [
          item.fullName,
          item.company,
          item.phone,
          item.toSee,
          item.notes,
          item.inquiry?.number ?? "",
        ].some((text) => text.toLowerCase().includes(q))
      );
    });
  }, [visitors, query, period, today]);

  function open(id: string, start: VisitorLogInput) {
    setError(null);
    setForm(start);
    setEditing(id);
  }

  const set = (patch: Partial<VisitorLogInput>) =>
    setForm((current) => ({ ...current, ...patch }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending || !editing) return;
    setError(null);
    setPending(true);
    try {
      const saved = await unwrap(
        editing === "new"
          ? createVisitorLogAction(orgCode, form)
          : updateVisitorLogAction(orgCode, editing, form),
      );
      setVisitors((current) =>
        [saved, ...current.filter((item) => item.id !== saved.id)].sort(
          (a, b) => b.visitedAt.localeCompare(a.visitedAt),
        ),
      );
      setEditing(null);
      showToast(
        saved.inquiry && editing === "new"
          ? `Logged. Inquiry ${saved.inquiry.number} started.`
          : editing === "new"
            ? "Logged"
            : "Entry corrected",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  async function remove(visitor: VisitorLogView) {
    if (pending) return;
    setPending(true);
    try {
      await unwrap(removeVisitorLogAction(orgCode, visitor.id));
      setVisitors((current) =>
        current.filter((item) => item.id !== visitor.id),
      );
      showToast("Entry removed");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove it.");
    } finally {
      setRemoving(null);
      setPending(false);
    }
  }

  const editingEntry = visitors.find((item) => item.id === editing);
  const call = form.kind === "call";

  return (
    <div className="w-full max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Visitors
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Everyone who comes to the door or calls. An inquiry goes straight to
            the department that handles it, and shows here how far it has got.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/${orgCode}/reception/visitors`}
            className="btn btn-secondary"
          >
            Monthly register
          </Link>
          <button
            type="button"
            onClick={() => open("new", emptyForm())}
            className="btn btn-primary"
          >
            Log a visitor or call
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap">
          {PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={item.key === period}
              onClick={() => setPeriod(item.key)}
              className={[
                "border px-2.5 py-1.5 text-sm font-medium transition first:rounded-l-lg last:rounded-r-lg",
                item.key === period
                  ? "border-primary bg-primary text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
              ].join(" ")}
            >
              {item.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name, company, phone, inquiry no.…"
          className="field min-w-0 flex-1 basis-40"
        />
        <span className="text-sm text-slate-500">
          {shown.length} {shown.length === 1 ? "entry" : "entries"}
        </span>
      </div>

      <div className="card mt-3">
        {shown.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">
            {visitors.length === 0
              ? "Nobody logged yet."
              : "Nothing here for this period or search."}
          </p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {shown.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3 sm:px-5"
              >
                <div className="min-w-0 flex-1 basis-64">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span
                      className={`chip ${
                        item.kind === "call"
                          ? "bg-violet-50 text-violet-800"
                          : "bg-sky-50 text-sky-800"
                      }`}
                    >
                      {item.kind === "call" ? "Call" : "Walk-in"}
                    </span>
                    <span className="font-medium break-words text-slate-900">
                      {item.fullName}
                    </span>
                    {item.company ? (
                      <span className="break-words text-slate-600">
                        {item.company}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {[
                      visitorPurposeLabel(item.purpose),
                      item.phone,
                      item.toSee ? `to see ${item.toSee}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {item.notes ? (
                    <p className="mt-1 text-sm break-words whitespace-pre-wrap text-slate-500">
                      {item.notes}
                    </p>
                  ) : null}
                  {item.inquiry ? (
                    <p className="mt-1.5">
                      <InquiryState visitor={item} />
                    </p>
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 sm:items-end sm:text-right">
                  <p className="text-sm text-slate-700">
                    {formatFriendlyDateTime(new Date(item.visitedAt))}
                  </p>
                  {item.loggedByName ? (
                    <p className="text-xs text-slate-500">
                      logged by {item.loggedByName}
                    </p>
                  ) : null}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={pending}
                      onClick={() => open(item.id, formOf(item))}
                    >
                      Change
                    </button>
                    {item.inquiry ? null : (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={pending}
                        onClick={() => setRemoving(item)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <form
            onSubmit={onSubmit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="visitor-log-title"
            className="card flex max-h-[90vh] w-full max-w-lg flex-col shadow-lg"
          >
            <div className="shrink-0 border-b border-slate-200 px-4 py-3 sm:px-5">
              <h3
                id="visitor-log-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                {editing === "new"
                  ? "Log a visitor or call"
                  : "Correct this entry"}
              </h3>
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-3.5 overflow-y-auto px-4 py-4 sm:grid-cols-2 sm:px-5">
              <div className="flex sm:col-span-2">
                {VISITOR_KINDS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={item.value === form.kind}
                    onClick={() => set({ kind: item.value })}
                    className={[
                      "flex-1 border px-3 py-2 text-sm font-medium transition first:rounded-l-lg last:rounded-r-lg",
                      item.value === form.kind
                        ? "border-primary bg-primary text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">
                  {call ? "Caller's name" : "Visitor's name"}
                  <span className="ml-0.5 text-red-600">*</span>
                </span>
                <input
                  required
                  autoFocus
                  value={form.fullName}
                  onChange={(event) => set({ fullName: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Company</span>
                <input
                  value={form.company}
                  onChange={(event) => set({ company: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Phone number</span>
                <input
                  inputMode="tel"
                  value={form.phone}
                  onChange={(event) => set({ phone: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">
                  {call ? "Asked for" : "Came to see"}
                </span>
                <input
                  list="visitor-to-see"
                  value={form.toSee}
                  onChange={(event) => set({ toSee: event.target.value })}
                  className="field"
                />
                <datalist id="visitor-to-see">
                  {staffNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="field-label">
                  Purpose<span className="ml-0.5 text-red-600">*</span>
                </span>
                <select
                  value={form.purpose}
                  disabled={Boolean(editingEntry?.inquiry)}
                  onChange={(event) =>
                    set({ purpose: event.target.value as VisitorPurpose })
                  }
                  className="field"
                >
                  {VISITOR_PURPOSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                {form.purpose === "inquiry" && !editingEntry?.inquiry ? (
                  <span className="text-xs text-slate-500">
                    Saving starts an inquiry in the department that handles new
                    inquiries, with these details on it.
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Date</span>
                <input
                  type="date"
                  required
                  max={today}
                  value={form.visitDate}
                  onChange={(event) => set({ visitDate: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Time</span>
                <input
                  type="time"
                  required
                  value={form.visitTime}
                  onChange={(event) => set({ visitTime: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="field-label">Notes</span>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) => set({ notes: event.target.value })}
                  className="field"
                />
              </label>
            </div>

            {error ? (
              <p
                role="alert"
                className="shrink-0 border-t border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800 sm:px-5"
              >
                {error}
              </p>
            ) : null}
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pending}
                onClick={() => setEditing(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={pending}
              >
                {pending ? "Saving…" : editing === "new" ? "Log it" : "Save"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDeleteDialog
        open={removing !== null}
        title="Remove this entry?"
        message={
          removing
            ? `${removing.fullName} will be taken off the register. The activity log keeps that it was removed, and by whom.`
            : ""
        }
        pending={pending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void remove(removing);
        }}
      />
    </div>
  );
}
