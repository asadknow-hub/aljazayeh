import "server-only";

import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { withTenantContext } from "@/db/client";
import { approvalForms, attendanceRecords, staffMembers } from "@/db/schema";
import { can } from "@/lib/access/access";
import {
  loadMonthAttendance,
  loadWorkingDay,
} from "@/lib/attendance/queries";
import {
  attendanceTotals,
  lateMinutes,
  type AttendanceGroup,
} from "@/lib/attendance/types";
import { isIsoMonth } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import { MEDICAL_COMPANY_SHARE } from "@/lib/forms/definitions";
import { resolveOrg } from "@/lib/org/resolve";

/** One employee's month, as Reception's records have it. */
export type StaffMonthRow = {
  staffId: string;
  employeeCode: string;
  fullName: string;
  group: AttendanceGroup;
  present: number;
  absent: number;
  half: number;
  /** Days on approved leave. */
  leave: number;
  /** Days up to yesterday with no mark at all. */
  notMarked: number;
  /** Days they came in late, of the days a time was noted. */
  late: number;
  /** Hours on approved overtime sheets. */
  overtimeHours: number;
  /** What the approved overtime comes to; null for who may not see pay. */
  overtimeAmount: number | null;
  /** Approved fines, in AED. */
  fines: number;
  /** Approved medical bills, in AED: the employee's own share. */
  medicalShare: number;
  /** Salary advances approved in the month, in AED. */
  advances: number;
};

export type StaffMonthReport = {
  companyName: string;
  month: string;
  rows: StaffMonthRow[];
  /** Whether overtime pay is shown to the person reading it. */
  showsPay: boolean;
  /** Overtime, fines and medical forms of the month still being signed. */
  awaitingApproval: number;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
/** What the employee pays of a medical bill; the company pays the rest. */
const employeeShare = (total: number) =>
  round2(total - round2(total * MEDICAL_COMPANY_SHARE));

/**
 * The month for every employee on one sheet: attendance, leave, overtime,
 * fines, medical and salary advances. It is what the salaries are worked out from, so only
 * approved forms count.
 */
export async function getStaffMonthReportForUser(
  userId: string,
  orgCode: string,
  month: string,
): Promise<StaffMonthReport | null> {
  if (!isIsoMonth(month)) return null;

  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return null;

    const today = appDateValue();
    const { dates, people } = await loadMonthAttendance(tx, org.id, month);
    const codes = new Map(
      (
        await tx
          .select({
            id: staffMembers.id,
            employeeCode: staffMembers.employeeCode,
          })
          .from(staffMembers)
          .where(eq(staffMembers.organizationId, org.id))
      ).map((row) => [row.id, row.employeeCode]),
    );

    const forms = await tx
      .select()
      .from(approvalForms)
      .where(
        and(
          eq(approvalForms.organizationId, org.id),
          inArray(approvalForms.formType, [
            "overtime",
            "fine_notice",
            "medical_claim",
            "salary_advance",
          ]),
        ),
      );
    // A form belongs to the month of the day it is about.
    const ofMonth = forms.filter(
      (form) =>
        (form.formType === "fine_notice" || form.formType === "salary_advance"
          ? appDateValue(form.createdAt)
          : (form.fields.date ?? "")
        ).slice(0, 7) === month,
    );
    const approved = ofMonth.filter((form) => form.status === "approved");

    const overtime = new Map<string, { hours: number; amount: number }>();
    const fines = new Map<string, number>();
    const medical = new Map<string, number>();
    const advances = new Map<string, number>();
    for (const form of approved) {
      if (form.formType === "overtime") {
        for (const line of form.lines) {
          const sum = overtime.get(line.staffId ?? "") ?? {
            hours: 0,
            amount: 0,
          };
          sum.hours += Number(line.hours) || 0;
          sum.amount += Number(line.amount) || 0;
          overtime.set(line.staffId ?? "", sum);
        }
      } else if (form.staffId) {
        const sums =
          form.formType === "fine_notice"
            ? fines
            : form.formType === "salary_advance"
              ? advances
              : medical;
        sums.set(
          form.staffId,
          (sums.get(form.staffId) ?? 0) + (Number(form.amount) || 0),
        );
      }
    }

    // Late arrivals, of the days Reception noted when someone came in.
    const hours = await loadWorkingDay(tx, org.id);
    const lateDays = new Map<string, number>();
    for (const row of await tx
      .select({
        staffId: attendanceRecords.staffId,
        timeIn: attendanceRecords.timeIn,
      })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.organizationId, org.id),
          gte(attendanceRecords.workDate, dates[0]!),
          lte(attendanceRecords.workDate, dates.at(-1)!),
        ),
      )) {
      if (lateMinutes(row.timeIn, hours.workStartsAt, hours.lateAfterMinutes)) {
        lateDays.set(row.staffId, (lateDays.get(row.staffId) ?? 0) + 1);
      }
    }

    const showsPay = can.seeOvertimePay(org.access);
    const count = (cells: string[], ...values: string[]) =>
      cells.filter((cell) => values.includes(cell)).length;

    return {
      companyName: org.name,
      month,
      showsPay,
      awaitingApproval: ofMonth.filter((form) => form.status === "pending")
        .length,
      rows: people.map((person) => ({
        staffId: person.staffId,
        employeeCode: codes.get(person.staffId) ?? "",
        fullName: person.fullName,
        group: person.group,
        present: attendanceTotals(person.cells).present,
        absent: count(person.cells, "absent"),
        half: attendanceTotals(person.cells).half,
        leave: count(person.cells, "vacation"),
        notMarked: person.cells.filter(
          (cell, index) => cell === "" && dates[index]! < today,
        ).length,
        late: lateDays.get(person.staffId) ?? 0,
        overtimeHours: round2(overtime.get(person.staffId)?.hours ?? 0),
        overtimeAmount: showsPay
          ? round2(overtime.get(person.staffId)?.amount ?? 0)
          : null,
        fines: round2(fines.get(person.staffId) ?? 0),
        medicalShare: employeeShare(medical.get(person.staffId) ?? 0),
        advances: round2(advances.get(person.staffId) ?? 0),
      })),
    };
  });
}
