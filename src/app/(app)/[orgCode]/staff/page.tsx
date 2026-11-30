import { can } from "@/lib/access/access";
import { StaffClient } from "@/app/(app)/[orgCode]/staff/staff-client";
import { loadOrgPage } from "@/lib/org/page";
import { listExpiringDocumentsForUser } from "@/lib/staff/document-queries";
import { listStaffForUser } from "@/lib/staff/queries";

export const instant = false;

export default async function StaffPage({
  params,
}: {
  params: Promise<{ orgCode: string }>;
}) {
  const { session, org } = await loadOrgPage(
    (await params).orgCode,
    can.manageStaff,
  );
  const [staff, expiring] = await Promise.all([
    listStaffForUser(session.userId, org.code),
    listExpiringDocumentsForUser(session.userId, org.code),
  ]);

  return (
    <StaffClient
      org={org}
      initialStaff={staff}
      expiringDocuments={expiring}
      closedDepartments={org.access.closedDepartments}
    />
  );
}
