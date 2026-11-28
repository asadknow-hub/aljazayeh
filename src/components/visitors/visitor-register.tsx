import { monthTitle } from "@/lib/attendance/types";
import {
  appDateValue,
  appTimeValue,
  formatFormDate,
} from "@/lib/datetime/format";
import { visitorPurposeLabel, type VisitorLogView } from "@/lib/visitors/types";

const cell =
  "border border-black px-1.5 py-1 align-top leading-tight print:py-[1.5px]";
const head = `${cell} bg-[#c8c8c8] text-center font-semibold`;

/**
 * The month's visitors and calls as a register, laid out to print (A4
 * landscape). What is on screen is what prints.
 */
export function VisitorRegister({
  companyName,
  month,
  visitors,
}: {
  companyName: string;
  month: string;
  /** The month's entries, oldest first. */
  visitors: VisitorLogView[];
}) {
  const inquiries = visitors.filter((item) => item.inquiry).length;
  const calls = visitors.filter((item) => item.kind === "call").length;

  return (
    <div className="print-landscape print-exact bg-white text-[11px] text-black print:text-[9.5px]">
      <table className="w-full min-w-[60rem] border-collapse print:min-w-0">
        <thead>
          <tr>
            <th
              colSpan={9}
              className={`${cell} py-1 text-center text-[17px] font-normal uppercase underline print:text-[14px]`}
            >
              {companyName}
            </th>
          </tr>
          <tr>
            <th
              colSpan={9}
              className={`${cell} text-center text-[12px] font-normal`}
            >
              VISITOR AND CALL REGISTER - {monthTitle(month)}
            </th>
          </tr>
          <tr>
            <th className={`${head} w-[4%]`}>SL NO</th>
            <th className={`${head} w-[8%]`}>DATE</th>
            <th className={`${head} w-[6%]`}>TIME</th>
            <th className={`${head} w-[7%]`}>VISIT / CALL</th>
            <th className={head}>NAME</th>
            <th className={head}>COMPANY / PHONE</th>
            <th className={`${head} w-[11%]`}>PURPOSE</th>
            <th className={`${head} w-[11%]`}>TO SEE</th>
            <th className={head}>NOTES / INQUIRY</th>
          </tr>
        </thead>
        <tbody>
          {visitors.length === 0 ? (
            <tr>
              <td colSpan={9} className={`${cell} py-6 text-center`}>
                Nobody was logged in this month.
              </td>
            </tr>
          ) : (
            visitors.map((item, index) => {
              const at = new Date(item.visitedAt);
              return (
                <tr key={item.id}>
                  <td className={`${cell} text-center`}>{index + 1}</td>
                  <td className={`${cell} text-center whitespace-nowrap`}>
                    {formatFormDate(appDateValue(at))}
                  </td>
                  <td className={`${cell} text-center`}>{appTimeValue(at)}</td>
                  <td className={`${cell} text-center`}>
                    {item.kind === "call" ? "CALL" : "VISIT"}
                  </td>
                  <td className={`${cell} uppercase`}>{item.fullName}</td>
                  <td className={cell}>
                    {[item.company, item.phone].filter(Boolean).join(" · ")}
                  </td>
                  <td className={`${cell} text-center`}>
                    {visitorPurposeLabel(item.purpose)}
                  </td>
                  <td className={cell}>{item.toSee}</td>
                  <td className={`${cell} whitespace-pre-wrap`}>
                    {[
                      item.notes,
                      item.inquiry
                        ? `${item.inquiry.number}: ${item.inquiry.state}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join("\n")}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={9} className={`${cell} font-semibold`}>
              TOTAL: {visitors.length} · VISITS: {visitors.length - calls} ·
              CALLS: {calls} · INQUIRIES STARTED: {inquiries}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
