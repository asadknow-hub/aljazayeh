import "server-only";

import { and, eq, gte, inArray } from "drizzle-orm";
import { withTenantContext } from "@/db/client";
import { inquiries } from "@/db/schema";
import { can } from "@/lib/access/access";
import { listStaffActivityLogsForUser } from "@/lib/activity/queries";
import { getAttendanceDayForUser } from "@/lib/attendance/queries";
import { WORKED_STATUSES } from "@/lib/attendance/types";
import type {
  AttendanceFigures,
  Dashboard,
  JobFigures,
} from "@/lib/dashboard/types";
import { appDateValue, appTimeValue } from "@/lib/datetime/format";
import {
  listInquiriesForDepartment,
  listInquiriesForUser,
} from "@/lib/inquiries/queries";
import {
  INQUIRY_STAGES,
  INQUIRY_WORKFLOW_DEPARTMENTS,
} from "@/lib/inquiries/stages";
import type { InquirySummary } from "@/lib/inquiries/types";
import { resolveOrg } from "@/lib/org/resolve";
import { getStaffMonthReportForUser } from "@/lib/reception/report";
import { listExpiringDocumentsForUser } from "@/lib/staff/document-queries";

const MONTHS_SHOWN = 6;

/** The month `back` months before the one `today` is in, as YYYY-MM. */
function monthBefore(today: string, back: number): string {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1 - back;
  const date = new Date(Date.UTC(year, month, 1));
  return date.toISOString().slice(0, 7);
}

const monthLabel = (month: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );

async function jobFigures(
  userId: string,
  orgCode: string,
  today: string,
): Promise<JobFigures | null> {
  const scope = await withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return null;
    if (can.viewAllInquiries(org.access)) {
      return { org, all: true, departments: [] };
    }
    const departments = INQUIRY_WORKFLOW_DEPARTMENTS.map(
      (item) => item.key,
    ).filter((key) => can.openDepartment(org.access, key));
    return departments.length > 0 ? { org, all: false, departments } : null;
  });
  if (!scope) return null;

  // The same lists the departments open, so nobody is counted a job here
  // that they could not open there.
  const lists: InquirySummary[][] = scope.all
    ? [await listInquiriesForUser(userId, orgCode)]
    : await Promise.all(
        scope.departments.map((key) =>
          listInquiriesForDepartment(userId, orgCode, key),
        ),
      );
  const jobs = [...new Map(lists.flat().map((job) => [job.id, job])).values()];

  const months = Array.from({ length: MONTHS_SHOWN }, (_, index) =>
    monthBefore(today, MONTHS_SHOWN - 1 - index),
  );
  // When each finished job was closed: the lists do not carry it.
  const finished = jobs.filter((job) => job.status === "completed");
  const closed =
    finished.length === 0
      ? []
      : await withTenantContext(userId, (tx) =>
          tx
            .select({ id: inquiries.id, closedAt: inquiries.closedAt })
            .from(inquiries)
            .where(
              and(
                eq(inquiries.organizationId, scope.org.id),
                inArray(
                  inquiries.id,
                  finished.map((job) => job.id),
                ),
                gte(inquiries.closedAt, new Date(`${months[0]}-01T00:00:00Z`)),
              ),
            ),
        );
  const closedMonths = closed
    .filter((row) => row.closedAt)
    .map((row) => appDateValue(row.closedAt!).slice(0, 7));

  const open = jobs.filter((job) => job.status === "open");
  const thisMonth = today.slice(0, 7);
  return {
    scope: scope.all ? "company" : "department",
    open: open.length,
    overdue: open.filter((job) => job.overdue).length,
    unassigned: open.filter((job) => !job.assignedStaffId).length,
    openValue: open.reduce((sum, job) => sum + job.totals.total, 0),
    completedThisMonth: closedMonths.filter((month) => month === thisMonth)
      .length,
    bySteps: INQUIRY_STAGES.map((stage) => ({
      key: stage.key,
      label: stage.label,
      count: open.filter((job) => job.currentStage === stage.key).length,
    })),
    byMonth: months.map((month) => ({
      month,
      label: monthLabel(month),
      opened: jobs.filter(
        (job) => appDateValue(new Date(job.createdAt)).slice(0, 7) === month,
      ).length,
      completed: closedMonths.filter((item) => item === month).length,
    })),
  };
}

async function attendanceFigures(
  userId: string,
  orgCode: string,
  today: string,
): Promise<AttendanceFigures | null> {
  // Each of these answers nothing to someone who may not use Reception.
  const [day, report, documents] = await Promise.all([
    getAttendanceDayForUser(userId, orgCode, today),
    getStaffMonthReportForUser(userId, orgCode, today.slice(0, 7)),
    listExpiringDocumentsForUser(userId, orgCode),
  ]);
  if (!day || !report) return null;

  const rows = day.rows.filter((row) => row.derived !== "not_joined");
  const sum = (key: "present" | "absent" | "half" | "leave") =>
    report.rows.reduce((total, row) => total + row[key], 0);
  return {
    total: rows.length,
    marked: rows.filter((row) => row.status || row.derived).length,
    present: rows.filter((row) => WORKED_STATUSES.includes(row.status)).length,
    absent: rows.filter((row) => row.status === "absent").length,
    onLeave: rows.filter((row) => !row.status && row.derived === "vacation")
      .length,
    late: rows.filter((row) => row.lateMinutes > 0).length,
    holiday: day.holiday,
    weeklyOff: day.weeklyOff,
    month: {
      present: sum("present"),
      absent: sum("absent"),
      half: sum("half"),
      leave: sum("leave"),
    },
    documentsRunningOut: documents.length,
  };
}

/**
 * The figures on a person's dashboard. Everything is counted from lists the
 * person may already open elsewhere, so the dashboard shows nobody anything
 * new: it only puts it in one place.
 */
export async function getDashboardForUser(
  userId: string,
  orgCode: string,
): Promise<Dashboard> {
  const today = appDateValue();
  const [jobs, attendance, activity] = await Promise.all([
    jobFigures(userId, orgCode, today),
    attendanceFigures(userId, orgCode, today),
    listStaffActivityLogsForUser(userId, orgCode),
  ]);
  return {
    today,
    hour: Number(appTimeValue().slice(0, 2)),
    jobs,
    attendance,
    activity: activity.slice(0, 6),
  };
}
