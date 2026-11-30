import { monthTitle } from "@/lib/attendance/types";
import {
  appDateValue,
  appTimeValue,
  formatFormDate,
} from "@/lib/datetime/format";
import {
  deliveryKindLabel,
  waitsAtReception,
  type DeliveryView,
} from "@/lib/deliveries/types";

const cell =
  "border border-black px-1.5 py-1 align-top leading-tight print:py-[1.5px]";
const head = `${cell} bg-[#c8c8c8] text-center font-semibold`;

/**
 * The month's courier and document register, laid out to print (A4
 * landscape). What is on screen is what prints.
 */
export function DeliveryRegister({
  companyName,
  month,
  deliveries,
}: {
  companyName: string;
  month: string;
  /** The month's entries, oldest first. */
  deliveries: DeliveryView[];
}) {
  const received = deliveries.filter((item) => item.direction === "in").length;
  const waiting = deliveries.filter(waitsAtReception).length;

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
              COURIER AND DOCUMENT REGISTER - {monthTitle(month)}
            </th>
          </tr>
          <tr>
            <th className={`${head} w-[4%]`}>SL NO</th>
            <th className={`${head} w-[8%]`}>DATE</th>
            <th className={`${head} w-[6%]`}>TIME</th>
            <th className={`${head} w-[8%]`}>IN / OUT</th>
            <th className={head}>WHAT</th>
            <th className={head}>FROM / TO</th>
            <th className={`${head} w-[14%]`}>COURIER / NUMBER</th>
            <th className={`${head} w-[11%]`}>FOR / SENT BY</th>
            <th className={`${head} w-[14%]`}>COLLECTED BY</th>
          </tr>
        </thead>
        <tbody>
          {deliveries.length === 0 ? (
            <tr>
              <td colSpan={9} className={`${cell} py-6 text-center`}>
                Nothing was entered in this month.
              </td>
            </tr>
          ) : (
            deliveries.map((item, index) => {
              const at = new Date(item.loggedAt);
              return (
                <tr key={item.id}>
                  <td className={`${cell} text-center`}>{index + 1}</td>
                  <td className={`${cell} text-center whitespace-nowrap`}>
                    {formatFormDate(appDateValue(at))}
                  </td>
                  <td className={`${cell} text-center`}>{appTimeValue(at)}</td>
                  <td className={`${cell} text-center`}>
                    {item.direction === "in" ? "RECEIVED" : "SENT OUT"}
                  </td>
                  <td className={cell}>
                    {deliveryKindLabel(item.kind)}: {item.description}
                  </td>
                  <td className={cell}>{item.party}</td>
                  <td className={cell}>
                    {[item.carrier, item.trackingNo]
                      .filter(Boolean)
                      .join(" · ")}
                  </td>
                  <td className={cell}>{item.staffName}</td>
                  <td className={cell}>
                    {item.direction === "out"
                      ? ""
                      : item.collectedAt
                        ? `${item.collectedBy}, ${formatFormDate(appDateValue(new Date(item.collectedAt)))}`
                        : "WAITING AT RECEPTION"}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={9} className={`${cell} font-semibold`}>
              TOTAL: {deliveries.length} · RECEIVED: {received} · SENT OUT:{" "}
              {deliveries.length - received} · STILL WAITING TO BE COLLECTED:{" "}
              {waiting}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
