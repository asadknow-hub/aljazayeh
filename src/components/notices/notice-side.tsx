"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { useToast } from "@/components/providers/toast-provider";
import { ApprovalPanel } from "@/components/signoffs/approval-panel";
import { ConfirmDeleteDialog } from "@/components/ui/confirm-delete-dialog";
import { unwrap } from "@/lib/actions/result";
import { formatFormDate } from "@/lib/datetime/format";
import {
  deliverNoticeAction,
  signNoticeAction,
  withdrawNoticeAction,
} from "@/lib/notices/actions";
import {
  DELIVERY_METHODS,
  noticeTitle,
  type DeliveryMethod,
  type NoticeDocument,
} from "@/lib/notices/types";

/**
 * What is done to a notice, beside the letter: where its signatures stand,
 * Reception's hand-over once everyone has signed, and taking it back.
 */
export function NoticeSide({
  orgCode,
  notice,
  today,
}: {
  orgCode: string;
  notice: NoticeDocument;
  /** Today's date in Dubai. */
  today: string;
}) {
  const title = noticeTitle(notice.kind);
  usePageTitle(title);
  const router = useRouter();
  const { showToast } = useToast();
  const [method, setMethod] = useState<DeliveryMethod>("handed");
  const [deliveredOn, setDeliveredOn] = useState(today);
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function deliver(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      await unwrap(
        deliverNoticeAction(orgCode, notice.id, { method, deliveredOn, note }),
      );
      showToast("Recorded as handed over");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record it.");
    } finally {
      setPending(false);
    }
  }

  async function withdraw() {
    if (pending) return;
    setPending(true);
    try {
      await unwrap(withdrawNoticeAction(orgCode, notice.id));
      showToast("Notice withdrawn");
      router.refresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not withdraw it.");
    } finally {
      setConfirming(false);
      setPending(false);
    }
  }

  const reference = `${notice.referenceNo} · ${notice.staffName}`;
  const printed = DELIVERY_METHODS.find(
    (item) => item.key === notice.deliveryMethod,
  )?.printed;

  return (
    <>
      {notice.status === "withdrawn" ? (
        <section className="card !border-slate-300 !bg-slate-100 p-4">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            {title}
          </p>
          <p className="text-sm font-medium text-slate-700">{reference}</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-slate-900">
            Withdrawn
          </h2>
          <p className="mt-0.5 text-sm text-slate-700">
            It was taken back before it reached the employee and is not in
            force.
          </p>
        </section>
      ) : (
        <ApprovalPanel
          title={title}
          reference={reference}
          signoffs={notice.signoffs}
          onSign={signNoticeAction.bind(null, orgCode, notice.id)}
        />
      )}

      {notice.status === "ready" ? (
        notice.canDeliver ? (
          <form
            onSubmit={deliver}
            className="card flex flex-col gap-3 !border-amber-300 !bg-amber-50 p-4"
          >
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Hand it to {notice.employee.fullName}
              </h3>
              <p className="mt-0.5 text-sm text-slate-700">
                Print it, have the employee sign the box for receiving it, then
                record here how it reached them.
              </p>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="field-label">How it reached the employee</span>
              <select
                value={method}
                onChange={(event) =>
                  setMethod(event.target.value as DeliveryMethod)
                }
                className="field"
              >
                {DELIVERY_METHODS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="field-label">On</span>
              <input
                type="date"
                required
                max={today}
                value={deliveredOn}
                onChange={(event) => setDeliveredOn(event.target.value)}
                className="field w-44"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="field-label">
                Note{method === "sent" ? " (how it was sent)" : " (optional)"}
              </span>
              <input
                value={note}
                maxLength={500}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  method === "sent"
                    ? "By WhatsApp to 050…"
                    : method === "refused"
                      ? "In front of the foreman"
                      : ""
                }
                className="field"
              />
            </label>
            {error ? (
              <p className="text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            <button type="submit" disabled={pending} className="btn btn-go">
              {pending ? "Recording…" : "Record as handed over"}
            </button>
          </form>
        ) : (
          <section className="card !border-violet-200 !bg-primary-soft p-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              With Reception to hand over
            </h3>
            <p className="mt-0.5 text-sm text-slate-700">
              Everyone has signed. Reception prints it, hands it to{" "}
              {notice.employee.fullName} and records how it reached them.
            </p>
          </section>
        )
      ) : null}

      {notice.status === "delivered" ? (
        <section className="card !border-emerald-300 !bg-emerald-50 p-4">
          <h3 className="font-display text-base font-semibold text-slate-900">
            Reached the employee
          </h3>
          <p className="mt-0.5 text-sm text-slate-700">
            {printed} on {formatFormDate(notice.deliveredOn ?? "")}
            {notice.deliveredByName ? `, by ${notice.deliveredByName}` : ""}.
            {notice.deliveryNote ? ` ${notice.deliveryNote}` : ""}
          </p>
        </section>
      ) : null}

      {notice.canWithdraw ? (
        <section className="card p-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Not going ahead with it?
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            It can be taken back until it has reached the employee.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirming(true)}
            className="btn btn-danger btn-sm mt-3"
          >
            Withdraw it
          </button>
        </section>
      ) : null}

      <ConfirmDeleteDialog
        open={confirming}
        title="Withdraw this notice?"
        message={`${notice.referenceNo} for ${notice.staffName} will not go to the employee. It stays on record as withdrawn.`}
        pending={pending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => void withdraw()}
      />
    </>
  );
}
