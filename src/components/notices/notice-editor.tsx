"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { DocumentSplit } from "@/components/documents/document-split";
import { NoticeLetter } from "@/components/notices/notice-letter";
import { usePageTitle } from "@/components/providers/page-title-provider";
import { useToast } from "@/components/providers/toast-provider";
import { AlertIcon, ArrowRightIcon, TrashIcon } from "@/components/ui/icons";
import { unwrap } from "@/lib/actions/result";
import { createNoticeAction } from "@/lib/notices/actions";
import {
  MAX_NOTICE_BODY,
  MAX_NOTICE_SIGNERS,
  MAX_NOTICE_SUBJECT,
  NOTICE_KINDS,
  type NoticeDocument,
  type NoticeDraftContext,
  type NoticeKind,
} from "@/lib/notices/types";

/**
 * A new notice or warning: what it says and who signs it on the left, the
 * letter itself filling in on the right. Issuing it starts the round of
 * signatures; once everyone has signed it goes to Reception to hand over.
 */
export function NoticeEditor({
  orgCode,
  context,
  now,
  listHref,
  startWith,
}: {
  orgCode: string;
  context: NoticeDraftContext;
  /** The moment the page was opened, as the letter's date. */
  now: string;
  listHref: string;
  /** The employee it is for, when it was started from their record. */
  startWith?: string;
}) {
  usePageTitle("New Notice or Warning");
  const router = useRouter();
  const { showToast } = useToast();
  const [staffId, setStaffId] = useState(
    context.employees.some((item) => item.id === startWith)
      ? (startWith ?? "")
      : "",
  );
  const [kind, setKind] = useState<NoticeKind>("warning");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [signerIds, setSignerIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const employee = context.employees.find((item) => item.id === staffId);
  // The employee does not approve their own notice.
  const available = context.signers.filter(
    (signer) =>
      signer.staffId !== staffId && !signerIds.includes(signer.staffId),
  );
  const chosen = signerIds.flatMap((id) => {
    const signer = context.signers.find((item) => item.staffId === id);
    return signer && signer.staffId !== staffId ? [signer] : [];
  });

  const preview: NoticeDocument = {
    id: "",
    referenceNo: "",
    kind,
    staffId,
    staffName: employee?.fullName ?? "",
    staffJobTitle: employee?.jobTitle ?? "",
    subject,
    status: "pending",
    state: "",
    issuedByName: context.issuedBy.fullName,
    createdAt: now,
    deliveredOn: null,
    body,
    company: context.company,
    employee: {
      fullName: employee?.fullName ?? "",
      jobTitle: employee?.jobTitle ?? "",
      employeeCode: employee?.employeeCode ?? "",
    },
    signoffs: {
      status: "pending",
      waitingFor: null,
      canSign: false,
      steps: [
        {
          label: "Issued by",
          preparer: true,
          expectedName: context.issuedBy.fullName,
          signed: null,
        },
        ...chosen.map((signer) => ({
          label: signer.label,
          preparer: false,
          expectedName: signer.fullName,
          signed: null,
        })),
      ],
    },
    deliveryMethod: "",
    deliveryNote: "",
    deliveredByName: "",
    canDeliver: false,
    canWithdraw: false,
  };

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    setPending(true);
    try {
      const created = await unwrap(
        createNoticeAction(orgCode, {
          staffId,
          kind,
          subject,
          body,
          signerIds: chosen.map((signer) => signer.staffId),
        }),
      );
      showToast(
        chosen.length > 0
          ? "Issued and sent for signatures"
          : "Issued and sent to Reception",
      );
      // Replaces this page, so going back does not return to a used form.
      router.replace(`/${orgCode}/notices/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not issue it.");
      setPending(false);
    }
  }

  return (
    <DocumentSplit
      backHref={listHref}
      side={
        <form
          onSubmit={onSubmit}
          className="card flex flex-col xl:max-h-[calc(100dvh-5rem)]"
        >
          <div className="shrink-0 border-b border-slate-200 px-4 py-3">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              New notice or warning
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Write it here; the letter beside it fills in as you type. It gets
              its number when you issue it.
            </p>
          </div>

          <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto px-4 py-4">
            <label className="flex flex-col gap-1.5">
              <span className="field-label">
                Employee<span className="ml-0.5 text-red-600">*</span>
              </span>
              <select
                required
                value={staffId}
                onChange={(event) => setStaffId(event.target.value)}
                className="field w-full"
              >
                <option value="">Select an employee</option>
                {context.employees.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.fullName}
                    {item.jobTitle ? ` · ${item.jobTitle}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="field-label">What it is</span>
              <div className="flex flex-wrap">
                {NOTICE_KINDS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={item.key === kind}
                    onClick={() => setKind(item.key)}
                    className={[
                      "flex-1 border px-3 py-2 text-sm font-medium transition first:rounded-l-lg last:rounded-r-lg",
                      item.key === kind
                        ? "border-primary bg-primary text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                    ].join(" ")}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="field-label">
                Subject<span className="ml-0.5 text-red-600">*</span>
              </span>
              <input
                required
                maxLength={MAX_NOTICE_SUBJECT}
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Repeated late arrival"
                className="field w-full"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="field-label">
                What the employee is told
                <span className="ml-0.5 text-red-600">*</span>
              </span>
              <textarea
                required
                rows={9}
                maxLength={MAX_NOTICE_BODY}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                className="field w-full"
              />
            </label>

            <div className="flex flex-col gap-2 border-t border-slate-200 pt-3.5">
              <span className="field-label">Who signs it</span>
              <p className="text-sm text-slate-600">
                You sign it by issuing it. It then goes to these people one
                after another, and to Reception to hand over once all of them
                have signed.
              </p>
              <ol className="flex flex-col gap-1.5">
                <li className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                  <span className="chip bg-slate-200 text-slate-700">1</span>
                  <span className="min-w-0 flex-1 break-words">
                    <span className="font-medium text-slate-900">
                      {context.issuedBy.fullName || "You"}
                    </span>{" "}
                    <span className="text-slate-500">· Issued by</span>
                  </span>
                </li>
                {chosen.map((signer, index) => (
                  <li
                    key={signer.staffId}
                    className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                  >
                    <span className="chip bg-slate-200 text-slate-700">
                      {index + 2}
                    </span>
                    <span className="min-w-0 flex-1 break-words">
                      <span className="font-medium text-slate-900">
                        {signer.fullName}
                      </span>{" "}
                      <span className="text-slate-500">· {signer.label}</span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Take ${signer.fullName} off`}
                      title="Take off"
                      onClick={() =>
                        setSignerIds((current) =>
                          current.filter((id) => id !== signer.staffId),
                        )
                      }
                      className="cursor-pointer rounded-md p-1 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ol>
              {chosen.length < MAX_NOTICE_SIGNERS && available.length > 0 ? (
                <select
                  aria-label="Add someone who signs it"
                  value=""
                  onChange={(event) => {
                    const id = event.target.value;
                    if (id) setSignerIds((current) => [...current, id]);
                  }}
                  className="field w-full"
                >
                  <option value="">Add someone who signs it…</option>
                  {available.map((signer) => (
                    <option key={signer.staffId} value={signer.staffId}>
                      {signer.fullName} · {signer.label}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="flex shrink-0 items-start gap-2 border-t border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          ) : null}

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 px-4 py-3">
            <Link href={listHref} className="btn btn-secondary">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={pending}
              className="btn btn-primary !items-center !py-1.5 text-left"
            >
              <span className="flex flex-col leading-tight">
                <span>{pending ? "Issuing…" : "Issue it"}</span>
                <span className="text-xs font-normal text-blue-100">
                  {chosen.length > 0
                    ? `Goes to ${chosen[0]!.fullName} to sign`
                    : "Goes to Reception to hand over"}
                </span>
              </span>
              <ArrowRightIcon className="h-5 w-5" />
            </button>
          </div>
        </form>
      }
    >
      <NoticeLetter notice={preview} />
    </DocumentSplit>
  );
}
