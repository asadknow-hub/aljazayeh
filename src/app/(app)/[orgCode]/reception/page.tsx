import { can } from "@/lib/access/access";
import { notFound } from "next/navigation";
import { ReceptionClient } from "@/app/(app)/[orgCode]/reception/reception-client";
import {
  getAttendanceDayForUser,
  getAttendanceGapsForUser,
} from "@/lib/attendance/queries";
import { appDateValue } from "@/lib/datetime/format";
import { listDeliveriesForUser } from "@/lib/deliveries/queries";
import { formTypesRaisedIn } from "@/lib/forms/definitions";
import { listApprovalFormsForUser } from "@/lib/forms/queries";
import { listNoticesForUser } from "@/lib/notices/queries";
import {
  listExpiringDocumentsForUser,
  listStaffContactsForUser,
} from "@/lib/staff/document-queries";
import { firstParam, loadOrgPage } from "@/lib/org/page";
import {
  isReceptionSection,
  type ReceptionSection,
} from "@/lib/reception/sections";
import { listStaffOptionsForUser } from "@/lib/staff/queries";
import {
  listLeaveBalancesForUser,
  listOrgVacationRequestsForUser,
} from "@/lib/vacation/queries";
import { listVisitorLogsForUser } from "@/lib/visitors/queries";

export const instant = false;

export default async function ReceptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgCode: string }>;
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const { session, org } = await loadOrgPage(
    (await params).orgCode,
    can.useReception,
  );

  const today = appDateValue();
  const formTypes = formTypesRaisedIn("reception");
  const [
    staff,
    vacations,
    visitors,
    attendance,
    gaps,
    notices,
    contacts,
    expiring,
    balances,
    deliveries,
    ...formLists
  ] = await Promise.all([
      listStaffOptionsForUser(session.userId, org.code),
      listOrgVacationRequestsForUser(session.userId, org.code),
      listVisitorLogsForUser(session.userId, org.code),
      getAttendanceDayForUser(session.userId, org.code, today),
      getAttendanceGapsForUser(session.userId, org.code, today.slice(0, 7)),
      listNoticesForUser(session.userId, org.code),
      listStaffContactsForUser(session.userId, org.code),
      listExpiringDocumentsForUser(session.userId, org.code),
      listLeaveBalancesForUser(session.userId, org.code),
      listDeliveriesForUser(session.userId, org.code),
      ...formTypes.map((type) =>
        listApprovalFormsForUser(session.userId, org.code, type),
      ),
    ]);
  if (!attendance) notFound();

  const section = firstParam((await searchParams).section);
  const initialSection: ReceptionSection = isReceptionSection(section)
    ? section
    : "today";

  return (
    <ReceptionClient
      org={org}
      staffOptions={staff}
      initialVacations={vacations}
      initialVisitors={visitors}
      forms={Object.fromEntries(
        formTypes.map((type, index) => [type, formLists[index]]),
      )}
      initialAttendance={attendance}
      attendanceGaps={gaps}
      notices={notices}
      canIssueNotice={can.issueNotice(org.access)}
      contacts={contacts}
      expiringDocuments={expiring}
      leaveBalances={balances}
      deliveries={deliveries}
      today={today}
      initialSection={initialSection}
    />
  );
}
