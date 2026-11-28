import { notFound } from "next/navigation";
import { MonthToolbar } from "@/components/documents/month-toolbar";
import { StaffMonthReportView } from "@/components/reception/staff-month-report";
import { can } from "@/lib/access/access";
import { isIsoMonth } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import { firstParam, loadOrgPage } from "@/lib/org/page";
import { getStaffMonthReportForUser } from "@/lib/reception/report";

export const instant = false;

/** The month for every employee on one sheet: on screen as it prints. */
export default async function StaffMonthReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgCode: string }>;
  searchParams: Promise<{ month?: string | string[] }>;
}) {
  const { session, org } = await loadOrgPage(
    (await params).orgCode,
    can.useReception,
  );

  const requested = firstParam((await searchParams).month);
  const month = isIsoMonth(requested) ? requested : appDateValue().slice(0, 7);
  const report = await getStaffMonthReportForUser(
    session.userId,
    org.code,
    month,
  );
  if (!report) notFound();

  return (
    <main className="flex-1 p-4 sm:p-6 print:p-0">
      <MonthToolbar
        title="Monthly Staff Report"
        basePath={`/${org.code}/reception/report`}
        backHref={`/${org.code}/reception`}
        month={month}
      />
      <div className="card overflow-x-auto p-3 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <StaffMonthReportView report={report} />
      </div>
    </main>
  );
}
