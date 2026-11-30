import { Letterhead } from "@/components/documents/letterhead";
import { SignoffBoxes } from "@/components/signoffs/signoff-boxes";
import { appDateValue, formatFormDate } from "@/lib/datetime/format";
import {
  DELIVERY_METHODS,
  noticeTitle,
  type NoticeDocument,
} from "@/lib/notices/types";

/**
 * A notice or warning as a letter on the company's letterhead: who it is
 * for, what it says, who signed it, and a box the employee signs for
 * receiving it. What is on screen is what prints.
 */
export function NoticeLetter({ notice }: { notice: NoticeDocument }) {
  const method = DELIVERY_METHODS.find(
    (item) => item.key === notice.deliveryMethod,
  );

  return (
    <section className="print-exact mx-auto w-full max-w-[210mm] bg-white p-8 text-[12px] text-black shadow-sm print:max-w-none print:p-0 print:shadow-none">
      <Letterhead company={notice.company} />

      {notice.status === "withdrawn" ? (
        <p className="mt-4 border border-black px-2 py-1 text-center text-[13px] font-bold tracking-widest uppercase">
          Withdrawn: not in force
        </p>
      ) : null}

      <div className="mt-6 flex items-baseline justify-between gap-4">
        <p>
          <span className="font-semibold">Ref No:</span>{" "}
          {notice.referenceNo || "given when it is issued"}
        </p>
        <p>
          <span className="font-semibold">Date:</span>{" "}
          {formatFormDate(appDateValue(new Date(notice.createdAt)))}
        </p>
      </div>

      <h3
        className="mt-6 text-center text-[17px] font-bold tracking-wide uppercase underline underline-offset-4"
        style={{ fontFamily: "inherit" }}
      >
        {noticeTitle(notice.kind)}
      </h3>

      <div className="mt-6 leading-[1.6]">
        <p>
          <span className="font-semibold">To:</span>{" "}
          <span className="font-semibold uppercase">
            {notice.employee.fullName || "…"}
          </span>
        </p>
        {notice.employee.employeeCode ? (
          <p>
            <span className="font-semibold">Employee ID:</span>{" "}
            {notice.employee.employeeCode}
          </p>
        ) : null}
        {notice.employee.jobTitle ? (
          <p>
            <span className="font-semibold">Profession:</span>{" "}
            {notice.employee.jobTitle}
          </p>
        ) : null}
      </div>

      <p className="mt-5 text-[13px] font-bold">
        Subject: <span className="underline">{notice.subject || "…"}</span>
      </p>

      <div className="mt-4 min-h-[12rem] text-[13px] leading-relaxed break-words whitespace-pre-wrap">
        {notice.body}
      </div>

      <div className="mt-8">
        <SignoffBoxes
          steps={notice.signoffs.steps}
          employeeBox={`RECEIVED BY ${notice.employee.fullName.toUpperCase()}`}
        />
      </div>

      {notice.status === "delivered" && method ? (
        <p className="mt-3 text-[11px] leading-snug">
          {method.printed} on {formatFormDate(notice.deliveredOn ?? "")}
          {notice.deliveredByName ? `, by ${notice.deliveredByName}` : ""}.
          {notice.deliveryNote ? ` ${notice.deliveryNote}` : ""}
        </p>
      ) : null}
    </section>
  );
}
