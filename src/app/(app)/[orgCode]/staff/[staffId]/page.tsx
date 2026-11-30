import { can } from "@/lib/access/access";
import { notFound } from "next/navigation";
import { StaffDetailClient } from "@/app/(app)/[orgCode]/staff/[staffId]/staff-detail-client";
import { listStaffNoticesForUser } from "@/lib/notices/queries";
import { firstParam, loadOrgPage } from "@/lib/org/page";
import { appDateValue } from "@/lib/datetime/format";
import { getStaffDocumentsForUser } from "@/lib/staff/document-queries";
import { getStaffForUser } from "@/lib/staff/queries";
import {
  isStaffDetailSection,
  type StaffDetailSection,
} from "@/lib/staff/types";
import {
  getLeaveBalanceForUser,
  listStaffVacationRequestsForUser,
} from "@/lib/vacation/queries";

export const instant = false;

export default async function StaffDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgCode: string; staffId: string }>;
  searchParams: Promise<{ section?: string | string[] }>;
}) {
  const { orgCode, staffId } = await params;
  const { session, org } = await loadOrgPage(orgCode, can.manageStaff);

  const staff = await getStaffForUser(session.userId, org.code, staffId);
  if (!staff) notFound();

  const vacations = await listStaffVacationRequestsForUser(
    session.userId,
    org.code,
    staffId,
  );
  const documents = await getStaffDocumentsForUser(
    session.userId,
    org.code,
    staffId,
  );
  const leaveBalance = await getLeaveBalanceForUser(
    session.userId,
    org.code,
    staffId,
  );
  const notices = await listStaffNoticesForUser(
    session.userId,
    org.code,
    staffId,
  );

  const section = firstParam((await searchParams).section);
  const initialSection: StaffDetailSection = isStaffDetailSection(section)
    ? section
    : "profile";

  return (
    <StaffDetailClient
      org={org}
      initialStaff={staff}
      initialVacations={vacations}
      notices={notices}
      documents={documents}
      leaveBalance={leaveBalance}
      today={appDateValue()}
      initialSection={initialSection}
      viewer={{
        staffId: org.access.staffId,
        canManageCompany: can.manageCompany(org.access),
      }}
      closedDepartments={org.access.closedDepartments}
    />
  );
}
