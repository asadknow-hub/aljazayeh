import { MonthToolbar } from "@/components/documents/month-toolbar";
import { VisitorRegister } from "@/components/visitors/visitor-register";
import { can } from "@/lib/access/access";
import { isIsoMonth } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import { firstParam, loadOrgPage } from "@/lib/org/page";
import { listVisitorLogsForUser } from "@/lib/visitors/queries";

export const instant = false;

/** The month's visitor and call register: on screen exactly as it prints. */
export default async function VisitorRegisterPage({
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
  const visitors = (await listVisitorLogsForUser(session.userId, org.code))
    .filter(
      (item) => appDateValue(new Date(item.visitedAt)).slice(0, 7) === month,
    )
    .reverse();

  return (
    <main className="flex-1 p-4 sm:p-6 print:p-0">
      <MonthToolbar
        title="Visitor Register"
        basePath={`/${org.code}/reception/visitors`}
        backHref={`/${org.code}/reception?section=visitors`}
        month={month}
      />
      <div className="card overflow-x-auto p-3 print:overflow-visible print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <VisitorRegister
          companyName={org.name}
          month={month}
          visitors={visitors}
        />
      </div>
    </main>
  );
}
