import { CompanyHomeClient } from "@/app/(app)/[orgCode]/company-home-client";
import { canOpenTile } from "@/lib/access/access";
import { getDashboardForUser } from "@/lib/dashboard/queries";
import { DEPARTMENTS } from "@/lib/departments/catalog";
import { loadOrgPage } from "@/lib/org/page";
import { getUserDisplayName } from "@/lib/profile/queries";
import { listMyTasksForUser } from "@/lib/tasks/queries";

export const instant = false;

/** The dashboard: what is waiting on the person, and the company at a glance. */
export default async function CompanyPage({
  params,
}: {
  params: Promise<{ orgCode: string }>;
}) {
  const { session, org } = await loadOrgPage((await params).orgCode);

  const [tasks, dashboard, display] = await Promise.all([
    listMyTasksForUser(session.userId, org.code),
    getDashboardForUser(session.userId, org.code),
    getUserDisplayName(session.userId),
  ]);

  return (
    <CompanyHomeClient
      org={org}
      firstName={
        (display?.fullName.trim() || session.username).split(/\s+/)[0] ?? ""
      }
      tiles={DEPARTMENTS.filter((dept) => canOpenTile(org.access, dept.key))}
      tasks={tasks}
      dashboard={dashboard}
    />
  );
}
