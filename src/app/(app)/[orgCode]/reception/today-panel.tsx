"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { AttendanceDay } from "@/lib/attendance/types";
import { addDays } from "@/lib/datetime/calendar";
import { appDateValue, formatFriendlyDate } from "@/lib/datetime/format";
import {
  FORM_DEFINITIONS,
  type ApprovalFormView,
  type FormType,
} from "@/lib/forms/definitions";
import {
  deliveryKindLabel,
  waitsAtReception,
  type DeliveryView,
} from "@/lib/deliveries/types";
import type { NoticeView } from "@/lib/notices/types";
import type { ReceptionSection } from "@/lib/reception/sections";
import {
  DOCUMENT_REMINDER_DAYS,
  DOCUMENT_URGENT_DAYS,
  expiryText,
  staffDocumentLabel,
  type ExpiringDocument,
} from "@/lib/staff/documents";
import {
  awaitsReturn,
  type VacationRequestView,
} from "@/lib/vacation/types";
import type { VisitorLogView } from "@/lib/visitors/types";

type TodayPanelProps = {
  orgCode: string;
  today: string;
  day: AttendanceDay;
  vacations: VacationRequestView[];
  visitors: VisitorLogView[];
  forms: Partial<Record<FormType, ApprovalFormView[]>>;
  /** Earlier days of this month on which somebody has no mark. */
  gaps: { date: string; missing: number }[];
  /** Notices and warnings the signed-in person may see. */
  notices: NoticeView[];
  /** Staff papers that have run out or are about to. */
  expiringDocuments: ExpiringDocument[];
  /** What has come in and gone out, newest first. */
  deliveries: DeliveryView[];
  /** Go to a section; for attendance, on a given day. */
  onOpen: (section: ReceptionSection, date?: string) => void;
};

/** Names in a line, the first few spelled out. */
function names(list: string[], show = 6): string {
  return list.length <= show
    ? list.join(", ")
    : `${list.slice(0, show).join(", ")} and ${list.length - show} more`;
}

function Tile({
  label,
  value,
  note,
  action,
}: {
  label: string;
  value: string;
  note: string;
  action: ReactNode;
}) {
  return (
    <div className="card flex min-w-0 flex-col gap-1 px-4 py-3">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
        {label}
      </p>
      <p className="font-display text-2xl font-semibold text-slate-900">
        {value}
      </p>
      <p className="min-h-[2.5rem] text-sm text-slate-600">{note}</p>
      <div className="mt-1">{action}</div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h3 className="border-b border-slate-200 px-4 py-2.5 font-display text-sm font-semibold text-slate-900">
        {title}
      </h3>
      <div className="px-4 py-3 text-sm text-slate-700">{children}</div>
    </section>
  );
}

const linkButton =
  "cursor-pointer text-sm font-medium text-primary hover:underline";

/**
 * Reception's day at a glance: who is in, who is away, who came, what is
 * still waiting for a signature, and what has been left undone.
 */
export function TodayPanel({
  orgCode,
  today,
  day,
  vacations,
  visitors,
  forms,
  gaps,
  notices,
  expiringDocuments,
  deliveries,
  onOpen,
}: TodayPanelProps) {
  // Attendance today.
  const due = day.rows.filter((row) => row.derived !== "not_joined");
  const onLeaveToday = due.filter((row) => row.derived === "vacation");
  const toMark = due.filter((row) => !row.status && !row.derived);
  const marked = due.filter((row) => row.status);
  const of = (status: string) =>
    marked.filter((row) => row.status === status).map((row) => row.fullName);
  const absent = of("absent");
  const half = of("half_day");
  const here = marked.length - absent.length - half.length;
  const late = due.filter((row) => row.lateMinutes > 0);
  // A public holiday needs no marks at all.
  const holidayToday = day.holiday;

  // Leave around today.
  const approved = vacations.filter((item) => item.status === "approved");
  const away = approved.filter(
    (item) =>
      item.startDate <= today && item.endDate >= today && !item.returnedOn,
  );
  const back = approved.filter(
    (item) => item.returnDate > today && item.returnDate <= addDays(today, 3),
  );
  // Their leave has ended and nobody has said when they were back.
  const dueBack = vacations.filter((item) => awaitsReturn(item, today));
  const leaving = vacations.filter(
    (item) =>
      item.status !== "rejected" &&
      item.startDate > today &&
      item.startDate <= addDays(today, 7),
  );

  // Visitors and calls today, and inquiries nobody has picked up.
  const todays = visitors.filter(
    (item) => appDateValue(new Date(item.visitedAt)) === today,
  );
  const calls = todays.filter((item) => item.kind === "call").length;
  const toHandOver = notices.filter((item) => item.status === "ready");
  const uncollected = deliveries.filter(waitsAtReception);
  const waitingInquiries = visitors.filter(
    (item) =>
      item.inquiry?.open && item.inquiry.state.includes("not taken yet"),
  );

  // What Reception raised and is still being signed, or came back rejected.
  const raised = [
    ...vacations.map((item) => ({
      id: item.id,
      href: `/${orgCode}/leave/${item.id}`,
      title: `Leave request · ${item.staffName}`,
      detail: `${formatFriendlyDate(item.startDate)} to ${formatFriendlyDate(item.endDate)}`,
      status: item.status,
      createdAt: item.createdAt,
    })),
    ...Object.values(forms)
      .flat()
      .map((item) => ({
        id: item.id,
        href: `/${orgCode}/forms/${item.id}`,
        title: `${FORM_DEFINITIONS[item.formType].title} · ${item.summary}`,
        detail: item.referenceNo,
        status: item.status,
        createdAt: item.createdAt,
      })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const waiting = raised.filter((item) => item.status === "pending");
  const recently = addDays(today, -14);
  const rejected = raised.filter(
    (item) =>
      item.status === "rejected" &&
      appDateValue(new Date(item.createdAt)) >= recently,
  );

  return (
    <div className="flex w-full max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Today
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {formatFriendlyDate(today)}
            {day.weeklyOff ? " · weekly day off" : ""}
          </p>
        </div>
        <Link
          href={`/${orgCode}/reception/report`}
          className="btn btn-secondary"
        >
          Monthly staff report
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile
          label="Attendance"
          // Of those who need a mark: not people on leave or on a holiday.
          value={`${marked.length} of ${marked.length + toMark.length} marked`}
          note={
            toMark.length > 0
              ? `${toMark.length} still to mark.`
              : `${here} in, ${absent.length} absent, ${half.length} half day.`
          }
          action={
            <button
              type="button"
              className={
                toMark.length > 0 ? "btn btn-primary btn-sm" : linkButton
              }
              onClick={() => onOpen("attendance")}
            >
              {toMark.length > 0 ? "Mark attendance" : "Open attendance"}
            </button>
          }
        />
        <Tile
          label="Visitors and calls"
          value={String(todays.length)}
          note={
            todays.length === 0
              ? "Nobody logged yet today."
              : `${todays.length - calls} at the door, ${calls} on the phone.`
          }
          action={
            <button
              type="button"
              className={linkButton}
              onClick={() => onOpen("visitors")}
            >
              Open the register
            </button>
          }
        />
        <Tile
          label="Waiting for approval"
          value={String(waiting.length)}
          note={
            waiting.length === 0
              ? "Nothing Reception raised is waiting."
              : "Leave requests and forms Reception raised."
          }
          action={
            rejected.length > 0 ? (
              <span className="text-sm font-medium text-red-700">
                {rejected.length} rejected lately
              </span>
            ) : (
              <span className="text-sm text-slate-500">
                None rejected lately
              </span>
            )
          }
        />
        <Tile
          label="Days not fully marked"
          value={String(gaps.length)}
          note={
            gaps.length === 0
              ? "This month's sheet is complete up to yesterday."
              : "Earlier days this month with someone unmarked."
          }
          action={
            <Link
              href={`/${orgCode}/reception/attendance`}
              className={linkButton}
            >
              Monthly sheet
            </Link>
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Block title="Who is not in today, or came late">
          {holidayToday ? (
            <p>
              Today is a public holiday ({holidayToday}). Nobody needs a mark;
              mark only those who work.
            </p>
          ) : absent.length +
              half.length +
              onLeaveToday.length +
              toMark.length +
              late.length ===
            0 ? (
            <p>Everyone is in, and on time.</p>
          ) : (
            <dl className="flex flex-col gap-2">
              {toMark.length > 0 ? (
                <div>
                  <dt className="font-medium text-slate-900">
                    Not marked yet ({toMark.length})
                  </dt>
                  <dd>{names(toMark.map((row) => row.fullName))}</dd>
                </div>
              ) : null}
              {absent.length > 0 ? (
                <div>
                  <dt className="font-medium text-slate-900">
                    Absent ({absent.length})
                  </dt>
                  <dd>{names(absent)}</dd>
                </div>
              ) : null}
              {half.length > 0 ? (
                <div>
                  <dt className="font-medium text-slate-900">
                    Half day ({half.length})
                  </dt>
                  <dd>{names(half)}</dd>
                </div>
              ) : null}
              {late.length > 0 ? (
                <div>
                  <dt className="font-medium text-slate-900">
                    Came late ({late.length})
                  </dt>
                  <dd>
                    {names(
                      late.map(
                        (row) => `${row.fullName} (${row.lateMinutes} min)`,
                      ),
                    )}
                  </dd>
                </div>
              ) : null}
              {onLeaveToday.length > 0 ? (
                <div>
                  <dt className="font-medium text-slate-900">
                    On leave ({onLeaveToday.length})
                  </dt>
                  <dd>{names(onLeaveToday.map((row) => row.fullName))}</dd>
                </div>
              ) : null}
            </dl>
          )}
        </Block>

        <Block title="Leave">
          {away.length + back.length + leaving.length + dueBack.length ===
          0 ? (
            <p>Nobody is away, back soon or leaving in the next week.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {dueBack.map((item) => (
                <li key={`due-${item.id}`}>
                  <span className="font-medium text-slate-900">
                    {item.staffName}
                  </span>{" "}
                  was due back {formatFriendlyDate(item.returnDate)}:{" "}
                  <button
                    type="button"
                    className={linkButton}
                    onClick={() => onOpen("vacation")}
                  >
                    confirm the day they returned
                  </button>
                </li>
              ))}
              {away.map((item) => (
                <li key={`away-${item.id}`}>
                  <span className="font-medium text-slate-900">
                    {item.staffName}
                  </span>{" "}
                  is away, back on duty {formatFriendlyDate(item.returnDate)}
                </li>
              ))}
              {back
                .filter((item) => !away.includes(item))
                .map((item) => (
                  <li key={`back-${item.id}`}>
                    <span className="font-medium text-slate-900">
                      {item.staffName}
                    </span>{" "}
                    is back on duty {formatFriendlyDate(item.returnDate)}
                  </li>
                ))}
              {leaving.map((item) => (
                <li key={`leaving-${item.id}`}>
                  <span className="font-medium text-slate-900">
                    {item.staffName}
                  </span>{" "}
                  goes on leave {formatFriendlyDate(item.startDate)}
                  {item.status === "pending" ? " (not approved yet)" : ""}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block title="Waiting for approval">
          {waiting.length + rejected.length === 0 ? (
            <p>Nothing Reception raised is waiting or was rejected lately.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100">
              {[...rejected, ...waiting].slice(0, 8).map((item) => (
                <li key={item.id} className="py-1.5 first:pt-0 last:pb-0">
                  <Link
                    href={item.href}
                    className="group flex flex-wrap items-baseline justify-between gap-x-3"
                  >
                    <span className="min-w-0 break-words font-medium text-slate-900 group-hover:underline">
                      {item.title}
                    </span>
                    <span
                      className={
                        item.status === "rejected"
                          ? "text-red-700"
                          : "text-slate-500"
                      }
                    >
                      {item.status === "rejected" ? "Rejected" : item.detail}
                    </span>
                  </Link>
                </li>
              ))}
              {waiting.length + rejected.length > 8 ? (
                <li className="pt-1.5 text-slate-500">
                  and {waiting.length + rejected.length - 8} more in the lists
                </li>
              ) : null}
            </ul>
          )}
        </Block>

        <Block title="Documents running out">
          {expiringDocuments.length === 0 ? (
            <p>
              No passport, visa, Emirates ID or other paper on record runs out
              in the next {DOCUMENT_REMINDER_DAYS} days.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {expiringDocuments.slice(0, 8).map((item) => (
                <li
                  key={`${item.staffId}-${item.kind}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-3"
                >
                  <span className="min-w-0 break-words">
                    <span className="font-medium text-slate-900">
                      {item.staffName}
                    </span>{" "}
                    · {staffDocumentLabel(item.kind)}
                  </span>
                  <span
                    className={
                      item.daysLeft <= DOCUMENT_URGENT_DAYS
                        ? "font-medium text-red-700"
                        : "text-amber-800"
                    }
                  >
                    {expiryText(item.daysLeft)}
                  </span>
                </li>
              ))}
              {expiringDocuments.length > 8 ? (
                <li className="text-slate-500">
                  and {expiringDocuments.length - 8} more
                </li>
              ) : null}
            </ul>
          )}
        </Block>

        <Block title="Left undone">
          {gaps.length +
            waitingInquiries.length +
            toHandOver.length +
            uncollected.length ===
          0 ? (
            <p>
              Nothing: the month is marked up to yesterday, every inquiry
              Reception sent has been picked up, and no notice or parcel is
              waiting to be handed over.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {uncollected.length > 0 ? (
                <div>
                  <p className="font-medium text-slate-900">
                    Received and waiting at Reception to be collected
                  </p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {uncollected.slice(0, 6).map((item) => (
                      <li key={item.id}>
                        {deliveryKindLabel(item.kind)}: {item.description}
                        {item.staffName ? ` · for ${item.staffName}` : ""}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className={`${linkButton} mt-1`}
                    onClick={() => onOpen("deliveries")}
                  >
                    Open the register
                  </button>
                </div>
              ) : null}
              {toHandOver.length > 0 ? (
                <div>
                  <p className="font-medium text-slate-900">
                    Notices signed and waiting to be handed over
                  </p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {toHandOver.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/${orgCode}/notices/${item.id}`}
                          className="text-primary hover:underline"
                        >
                          {item.referenceNo} · {item.staffName} ·{" "}
                          {item.subject}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {gaps.length > 0 ? (
                <div>
                  <p className="font-medium text-slate-900">
                    Days this month with someone not marked
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {gaps.map((gap) => (
                      <button
                        key={gap.date}
                        type="button"
                        onClick={() => onOpen("attendance", gap.date)}
                        className="chip cursor-pointer bg-amber-50 text-amber-900 hover:bg-amber-100"
                      >
                        {formatFriendlyDate(gap.date)} · {gap.missing} missing
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              {waitingInquiries.length > 0 ? (
                <div>
                  <p className="font-medium text-slate-900">
                    Inquiries Reception sent that nobody has taken yet
                  </p>
                  <ul className="mt-1 flex flex-col gap-1">
                    {waitingInquiries.map((item) => (
                      <li key={item.id}>
                        <span className="font-mono text-[13px]">
                          {item.inquiry!.number}
                        </span>{" "}
                        · {item.company || item.fullName} · logged{" "}
                        {formatFriendlyDate(new Date(item.visitedAt))}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </Block>
      </div>
    </div>
  );
}
