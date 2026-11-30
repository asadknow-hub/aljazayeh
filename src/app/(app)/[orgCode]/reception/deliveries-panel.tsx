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
import {
  collectDeliveryAction,
  removeDeliveryAction,
  saveDeliveryAction,
} from "@/lib/deliveries/actions";
import {
  DELIVERY_DIRECTIONS,
  DELIVERY_KINDS,
  deliveryKindLabel,
  waitsAtReception,
  type DeliveryDirection,
  type DeliveryInput,
  type DeliveryKind,
  type DeliveryView,
} from "@/lib/deliveries/types";
import { useServerState } from "@/lib/react/use-server-state";

const VIEWS = [
  { key: "waiting", label: "Waiting to be collected" },
  { key: "today", label: "Today" },
  { key: "month", label: "This month" },
  { key: "all", label: "All" },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

function emptyForm(): DeliveryInput {
  const now = new Date();
  return {
    direction: "in",
    kind: "parcel",
    description: "",
    party: "",
    carrier: "",
    trackingNo: "",
    staffName: "",
    date: appDateValue(now),
    time: appTimeValue(now),
  };
}

function formOf(item: DeliveryView): DeliveryInput {
  const at = new Date(item.loggedAt);
  return {
    direction: item.direction,
    kind: item.kind,
    description: item.description,
    party: item.party,
    carrier: item.carrier,
    trackingNo: item.trackingNo,
    staffName: item.staffName,
    date: appDateValue(at),
    time: appTimeValue(at),
  };
}

/**
 * Reception's register of what comes in and goes out: parcels, documents,
 * cheques and samples. Something received waits here until whoever it is
 * for collects it.
 */
export function DeliveriesPanel({
  orgCode,
  initialDeliveries,
  staffNames,
}: {
  orgCode: string;
  initialDeliveries: DeliveryView[];
  /** Names offered for who it is for and who collected it. */
  staffNames: string[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [items, setItems] = useServerState(initialDeliveries);
  /** The entry being changed, "new" while one is being entered. */
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<DeliveryInput>(emptyForm);
  /** The received item being handed over, and to whom. */
  const [collecting, setCollecting] = useState<string | null>(null);
  const [collector, setCollector] = useState("");
  const [removing, setRemoving] = useState<DeliveryView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [query, setQuery] = useState("");
  const waiting = items.filter(waitsAtReception).length;
  const [view, setView] = useState<ViewKey>(waiting > 0 ? "waiting" : "month");

  const today = appDateValue();
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const day = appDateValue(new Date(item.loggedAt));
      if (view === "waiting" && !waitsAtReception(item)) return false;
      if (view === "today" && day !== today) return false;
      if (view === "month" && day.slice(0, 7) !== today.slice(0, 7)) {
        return false;
      }
      return (
        !q ||
        [
          item.description,
          item.party,
          item.carrier,
          item.trackingNo,
          item.staffName,
          item.collectedBy,
        ].some((text) => text.toLowerCase().includes(q))
      );
    });
  }, [items, query, view, today]);

  const replace = (saved: DeliveryView) =>
    setItems((current) =>
      [saved, ...current.filter((item) => item.id !== saved.id)].sort((a, b) =>
        b.loggedAt.localeCompare(a.loggedAt),
      ),
    );
  const set = (patch: Partial<DeliveryInput>) =>
    setForm((current) => ({ ...current, ...patch }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending || !editing) return;
    setError(null);
    setPending(true);
    try {
      replace(
        await unwrap(
          saveDeliveryAction(orgCode, editing === "new" ? null : editing, form),
        ),
      );
      showToast(editing === "new" ? "Entered" : "Entry corrected");
      setEditing(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  async function collect(item: DeliveryView) {
    if (pending) return;
    setPending(true);
    try {
      replace(await unwrap(collectDeliveryAction(orgCode, item.id, collector)));
      showToast(`Handed to ${collector.trim()}`);
      setCollecting(null);
      setCollector("");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setPending(false);
    }
  }

  async function remove(item: DeliveryView) {
    if (pending) return;
    setPending(true);
    try {
      await unwrap(removeDeliveryAction(orgCode, item.id));
      setItems((current) => current.filter((row) => row.id !== item.id));
      showToast("Entry removed");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not remove it.");
    } finally {
      setRemoving(null);
      setPending(false);
    }
  }

  const received = form.direction === "in";

  return (
    <div className="w-full max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Courier and documents
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Every parcel, document, cheque and sample that comes in or goes out.
            Something received waits here until whoever it is for collects it.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/${orgCode}/reception/deliveries`}
            className="btn btn-secondary"
          >
            Monthly register
          </Link>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setForm(emptyForm());
              setEditing("new");
            }}
            className="btn btn-primary"
          >
            Enter an item
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap">
          {VIEWS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={item.key === view}
              onClick={() => setView(item.key)}
              className={[
                "border px-2.5 py-1.5 text-sm font-medium transition first:rounded-l-lg last:rounded-r-lg",
                item.key === view
                  ? "border-primary bg-primary text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
              ].join(" ")}
            >
              {item.label}
              {item.key === "waiting" && waiting > 0 ? ` (${waiting})` : ""}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search what, from whom, tracking no.…"
          className="field min-w-0 flex-1 basis-40"
        />
      </div>

      <div className="card mt-3">
        {shown.length === 0 ? (
          <p className="px-4 py-6 text-sm text-slate-600 sm:px-5">
            {view === "waiting"
              ? "Nothing is waiting at Reception to be collected."
              : items.length === 0
                ? "Nothing entered yet."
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
                        item.direction === "in"
                          ? "bg-sky-50 text-sky-800"
                          : "bg-violet-50 text-violet-800"
                      }`}
                    >
                      {item.direction === "in" ? "Received" : "Sent out"}
                    </span>
                    <span className="font-medium break-words text-slate-900">
                      {deliveryKindLabel(item.kind)}: {item.description}
                    </span>
                  </p>
                  <p className="mt-1 text-sm break-words text-slate-600">
                    {[
                      item.party
                        ? `${item.direction === "in" ? "From" : "To"} ${item.party}`
                        : "",
                      item.carrier,
                      item.trackingNo,
                      item.staffName
                        ? `${item.direction === "in" ? "for" : "sent by"} ${item.staffName}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {item.direction === "in" ? (
                    item.collectedAt ? (
                      <p className="mt-1 text-sm text-emerald-800">
                        Collected by {item.collectedBy},{" "}
                        {formatFriendlyDateTime(new Date(item.collectedAt))}
                      </p>
                    ) : collecting === item.id ? (
                      <div className="mt-2 flex flex-wrap items-end gap-2">
                        <label className="flex min-w-0 flex-1 basis-40 flex-col gap-1">
                          <span className="field-label">Handed to</span>
                          <input
                            autoFocus
                            list="delivery-staff"
                            value={collector}
                            onChange={(event) =>
                              setCollector(event.target.value)
                            }
                            className="field !py-1"
                          />
                        </label>
                        <button
                          type="button"
                          className="btn btn-go btn-sm"
                          disabled={pending || !collector.trim()}
                          onClick={() => void collect(item)}
                        >
                          Collected
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={pending}
                          onClick={() => setCollecting(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1 text-sm font-medium text-amber-800">
                        Waiting at Reception
                      </p>
                    )
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col gap-1.5 sm:items-end sm:text-right">
                  <p className="text-sm text-slate-700">
                    {formatFriendlyDateTime(new Date(item.loggedAt))}
                  </p>
                  {item.loggedByName ? (
                    <p className="text-xs text-slate-500">
                      entered by {item.loggedByName}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {waitsAtReception(item) && collecting !== item.id ? (
                      <button
                        type="button"
                        className="btn btn-go btn-sm"
                        disabled={pending}
                        onClick={() => {
                          setCollector(item.staffName);
                          setCollecting(item.id);
                        }}
                      >
                        Hand over
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={pending}
                      onClick={() => {
                        setError(null);
                        setForm(formOf(item));
                        setEditing(item.id);
                      }}
                    >
                      Change
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={pending}
                      onClick={() => setRemoving(item)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <datalist id="delivery-staff">
        {staffNames.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <form
            onSubmit={onSubmit}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delivery-title"
            className="card flex max-h-[90vh] w-full max-w-lg flex-col shadow-lg"
          >
            <div className="shrink-0 border-b border-slate-200 px-4 py-3 sm:px-5">
              <h3
                id="delivery-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                {editing === "new" ? "Enter an item" : "Correct this entry"}
              </h3>
            </div>

            <div className="grid min-h-0 grid-cols-1 gap-3.5 overflow-y-auto px-4 py-4 sm:grid-cols-2 sm:px-5">
              <div className="flex sm:col-span-2">
                {DELIVERY_DIRECTIONS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={item.value === form.direction}
                    onClick={() =>
                      set({ direction: item.value as DeliveryDirection })
                    }
                    className={[
                      "flex-1 border px-3 py-2 text-sm font-medium transition first:rounded-l-lg last:rounded-r-lg",
                      item.value === form.direction
                        ? "border-primary bg-primary text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">What it is</span>
                <select
                  value={form.kind}
                  onChange={(event) =>
                    set({ kind: event.target.value as DeliveryKind })
                  }
                  className="field"
                >
                  {DELIVERY_KINDS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">
                  {received ? "For whom" : "Sent by"}
                </span>
                <input
                  list="delivery-staff"
                  value={form.staffName}
                  onChange={(event) => set({ staffName: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="field-label">
                  Description<span className="ml-0.5 text-red-600">*</span>
                </span>
                <input
                  required
                  autoFocus
                  value={form.description}
                  onChange={(event) => set({ description: event.target.value })}
                  placeholder={
                    received ? "Box of welding rods" : "Signed quotation"
                  }
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="field-label">{received ? "From" : "To"}</span>
                <input
                  value={form.party}
                  onChange={(event) => set({ party: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">
                  {received
                    ? "Courier, or how it came"
                    : "Courier, or how it went"}
                </span>
                <input
                  value={form.carrier}
                  onChange={(event) => set({ carrier: event.target.value })}
                  placeholder="Aramex, by hand, driver…"
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Tracking / cheque no.</span>
                <input
                  value={form.trackingNo}
                  onChange={(event) => set({ trackingNo: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Date</span>
                <input
                  type="date"
                  required
                  max={today}
                  value={form.date}
                  onChange={(event) => set({ date: event.target.value })}
                  className="field"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="field-label">Time</span>
                <input
                  type="time"
                  required
                  value={form.time}
                  onChange={(event) => set({ time: event.target.value })}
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
                {pending ? "Saving…" : editing === "new" ? "Enter it" : "Save"}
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
            ? `"${removing.description}" will be taken off the register. The activity log keeps that it was removed, and by whom.`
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
