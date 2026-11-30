import { ATTENDANCE_GROUPS, monthTitle } from "@/lib/attendance/types";
import { formatAmount } from "@/lib/forms/definitions";
import type { StaffMonthReport, StaffMonthRow } from "@/lib/reception/report";

const cell = "border border-black px-1.5 py-1 leading-tight print:py-[1.5px]";
const head = `${cell} bg-[#c8c8c8] text-center font-semibold`;
const num = `${cell} text-center tabular-nums`;

const money = (value: number) => (value ? formatAmount(value) : "");
const days = (value: number) => (value ? String(value) : "");

/**
 * The month for every employee on one sheet, laid out to print (A4
 * landscape). What is on screen is what prints.
 */
export function StaffMonthReportView({ report }: { report: StaffMonthReport }) {
  const columns = report.showsPay ? 14 : 13;
  const sum = (rows: StaffMonthRow[], key: keyof StaffMonthRow) =>
    rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);

  return (
    <div className="print-landscape print-exact bg-white text-[11px] text-black print:text-[9.5px]">
      <table className="w-full min-w-[60rem] border-collapse print:min-w-0">
        <thead>
          <tr>
            <th
              colSpan={columns}
              className={`${cell} py-1 text-center text-[17px] font-normal uppercase underline print:text-[14px]`}
            >
              {report.companyName}
            </th>
          </tr>
          <tr>
            <th
              colSpan={columns}
              className={`${cell} text-center text-[12px] font-normal`}
            >
              MONTHLY STAFF REPORT - {monthTitle(report.month)}
            </th>
          </tr>
          <tr>
            <th className={`${head} w-[4%]`}>SL NO</th>
            <th className={`${head} w-[8%]`}>EMP ID</th>
            <th className={head}>EMPLOYEE NAME</th>
            <th className={`${head} w-[7%]`}>PRESENT DAYS</th>
            <th className={`${head} w-[7%]`}>ABSENT DAYS</th>
            <th className={`${head} w-[6%]`}>HALF DAYS</th>
            <th className={`${head} w-[7%]`}>LEAVE DAYS</th>
            <th className={`${head} w-[7%]`}>NOT MARKED</th>
            <th className={`${head} w-[6%]`}>LATE DAYS</th>
            <th className={`${head} w-[8%]`}>OVER TIME HOURS</th>
            {report.showsPay ? (
              <th className={`${head} w-[9%]`}>OVER TIME AMOUNT</th>
            ) : null}
            <th className={`${head} w-[8%]`}>FINES (AED)</th>
            <th className={`${head} w-[10%]`}>
              MEDICAL, EMPLOYEE&apos;S 30% (AED)
            </th>
            <th className={`${head} w-[8%]`}>SALARY ADVANCES (AED)</th>
          </tr>
        </thead>
        {ATTENDANCE_GROUPS.map((group) => {
          const rows = report.rows.filter((row) => row.group === group.key);
          if (rows.length === 0) return null;
          return (
            <tbody key={group.key}>
              <tr>
                <td
                  colSpan={columns}
                  className={`${cell} bg-[#e3e3e3] font-semibold uppercase`}
                >
                  {group.label}
                </td>
              </tr>
              {rows.map((row, index) => (
                <tr key={row.staffId}>
                  <td className={num}>{index + 1}</td>
                  <td className={`${cell} text-center font-mono`}>
                    {row.employeeCode}
                  </td>
                  <td className={`${cell} uppercase`}>{row.fullName}</td>
                  <td className={num}>{days(row.present)}</td>
                  <td className={num}>{days(row.absent)}</td>
                  <td className={num}>{days(row.half)}</td>
                  <td className={num}>{days(row.leave)}</td>
                  <td className={num}>{days(row.notMarked)}</td>
                  <td className={num}>{days(row.late)}</td>
                  <td className={num}>{days(row.overtimeHours)}</td>
                  {report.showsPay ? (
                    <td className={num}>{money(row.overtimeAmount ?? 0)}</td>
                  ) : null}
                  <td className={num}>{money(row.fines)}</td>
                  <td className={num}>{money(row.medicalShare)}</td>
                  <td className={num}>{money(row.advances)}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td colSpan={3} className={`${cell} text-right`}>
                  TOTAL {group.label.toUpperCase()}
                </td>
                <td className={num}>{days(sum(rows, "present"))}</td>
                <td className={num}>{days(sum(rows, "absent"))}</td>
                <td className={num}>{days(sum(rows, "half"))}</td>
                <td className={num}>{days(sum(rows, "leave"))}</td>
                <td className={num}>{days(sum(rows, "notMarked"))}</td>
                <td className={num}>{days(sum(rows, "late"))}</td>
                <td className={num}>
                  {days(Math.round(sum(rows, "overtimeHours") * 100) / 100)}
                </td>
                {report.showsPay ? (
                  <td className={num}>{money(sum(rows, "overtimeAmount"))}</td>
                ) : null}
                <td className={num}>{money(sum(rows, "fines"))}</td>
                <td className={num}>{money(sum(rows, "medicalShare"))}</td>
                <td className={num}>{money(sum(rows, "advances"))}</td>
              </tr>
            </tbody>
          );
        })}
        {report.rows.length === 0 ? (
          <tbody>
            <tr>
              <td colSpan={columns} className={`${cell} py-6 text-center`}>
                Nobody was on the staff list in this month.
              </td>
            </tr>
          </tbody>
        ) : null}
      </table>
      <p className="mt-2 text-[10px] leading-snug">
        Present days include OFF, MD and public holidays, as on the attendance
        sheet. Late days are counted on the days a time of coming in was noted.
        Overtime, fines, medical and salary advances count once they are
        approved
        {report.awaitingApproval > 0
          ? `; ${report.awaitingApproval} ${report.awaitingApproval === 1 ? "form" : "forms"} of this month ${report.awaitingApproval === 1 ? "is" : "are"} still being signed and not counted yet`
          : ""}
        . Overtime belongs to the day it was worked, a medical bill to its date,
        a fine or a salary advance to the day it was raised.
      </p>
    </div>
  );
}
