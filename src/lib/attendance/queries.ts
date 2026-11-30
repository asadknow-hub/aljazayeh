import "server-only";

import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { withTenantContext, type DbTransaction } from "@/db/client";
import {
  attendanceRecords,
  companyHolidays,
  organizationSettings,
  staffDepartmentAssignments,
  staffMembers,
  vacationRequests,
} from "@/db/schema";
import { assertCan, can } from "@/lib/access/access";
import { insertStaffActivityLog } from "@/lib/activity/record";
import {
  ATTENDANCE_STATUSES,
  attendanceTotals,
  isAttendanceStatus,
  isClockTime,
  isWeeklyOff,
  lateMinutes,
  WORKED_STATUSES,
  type AttendanceCell,
  type CompanyHoliday,
  type AttendanceDay,
  type AttendanceGroup,
  type AttendanceMark,
  type AttendanceSheet,
  type AttendanceStatus,
} from "@/lib/attendance/types";
import {
  addDays,
  datesOfMonth,
  isIsoDate,
  isIsoMonth,
} from "@/lib/datetime/calendar";
import { appDateValue, formatFormDate } from "@/lib/datetime/format";
import { UserError } from "@/lib/errors";
import { isUuid } from "@/lib/ids";
import { requireOrg, resolveOrg } from "@/lib/org/resolve";

type Person = {
  id: string;
  fullName: string;
  jobTitle: string;
  status: string;
  joinedOn: string | null;
  group: AttendanceGroup;
};

/** Everyone on the company's staff list, with the sheet they belong to. */
async function loadPeople(
  tx: DbTransaction,
  organizationId: string,
): Promise<Person[]> {
  const rows = await tx
    .select({
      id: staffMembers.id,
      fullName: staffMembers.fullName,
      jobTitle: staffMembers.jobTitle,
      status: staffMembers.status,
      joinedOn: staffMembers.joinedOn,
      isWorker: sql<boolean>`exists (
        select 1 from ${staffDepartmentAssignments}
        where ${staffDepartmentAssignments.staffId} = ${staffMembers.id}
          and ${staffDepartmentAssignments.departmentKey} = 'workers'
      )`,
    })
    .from(staffMembers)
    .where(eq(staffMembers.organizationId, organizationId))
    .orderBy(asc(staffMembers.fullName));

  return rows.map(({ isWorker, ...person }) => ({
    ...person,
    group: isWorker ? "workers" : "office",
  }));
}

const markLabel = (status: string) =>
  ATTENDANCE_STATUSES.find((item) => item.key === status)?.label ?? status;

type Period = { from: string; to: string };

/** Entered marks in a period, as staffId → date → status. */
async function loadMarks(
  tx: DbTransaction,
  organizationId: string,
  period: Period,
) {
  const rows = await tx
    .select({
      staffId: attendanceRecords.staffId,
      workDate: attendanceRecords.workDate,
      status: attendanceRecords.status,
    })
    .from(attendanceRecords)
    .where(
      and(
        eq(attendanceRecords.organizationId, organizationId),
        gte(attendanceRecords.workDate, period.from),
        lte(attendanceRecords.workDate, period.to),
      ),
    );

  const marks = new Map<string, Map<string, AttendanceStatus>>();
  for (const row of rows) {
    if (!isAttendanceStatus(row.status)) continue;
    const byDate = marks.get(row.staffId) ?? new Map();
    byDate.set(row.workDate, row.status);
    marks.set(row.staffId, byDate);
  }
  return marks;
}

/** Approved leave overlapping a period, as staffId → [start, end] ranges. */
async function loadApprovedLeave(
  tx: DbTransaction,
  organizationId: string,
  period: Period,
) {
  const rows = await tx
    .select({
      staffId: vacationRequests.staffId,
      startDate: vacationRequests.startDate,
      endDate: vacationRequests.endDate,
      returnedOn: vacationRequests.returnedOn,
    })
    .from(vacationRequests)
    .where(
      and(
        eq(vacationRequests.organizationId, organizationId),
        eq(vacationRequests.status, "approved"),
        lte(vacationRequests.startDate, period.to),
        gte(vacationRequests.endDate, period.from),
      ),
    );

  const leave = new Map<string, Period[]>();
  for (const row of rows) {
    // Back early, the days after the return are working days again.
    const to =
      row.returnedOn && row.returnedOn <= row.endDate
        ? addDays(row.returnedOn, -1)
        : row.endDate;
    if (to < row.startDate) continue;
    const ranges = leave.get(row.staffId) ?? [];
    ranges.push({ from: row.startDate, to });
    leave.set(row.staffId, ranges);
  }
  return leave;
}

/** Public holidays in a period, as date → name. */
async function loadHolidays(
  tx: DbTransaction,
  organizationId: string,
  period: Period,
): Promise<Map<string, string>> {
  const rows = await tx
    .select({ date: companyHolidays.holidayDate, name: companyHolidays.name })
    .from(companyHolidays)
    .where(
      and(
        eq(companyHolidays.organizationId, organizationId),
        gte(companyHolidays.holidayDate, period.from),
        lte(companyHolidays.holidayDate, period.to),
      ),
    );
  return new Map(rows.map((row) => [row.date, row.name]));
}

/**
 * A day that needs no mark: before the person joined, on approved leave, or
 * a public holiday. Leave runs through a holiday: it is counted in days of
 * the calendar.
 */
function derivedCell(
  person: Person,
  date: string,
  leave: Period[] | undefined,
  holidays: Map<string, string>,
): "vacation" | "not_joined" | "holiday" | "" {
  if (person.joinedOn && date < person.joinedOn) return "not_joined";
  if (leave?.some((range) => date >= range.from && date <= range.to)) {
    return "vacation";
  }
  if (holidays.has(date)) return "holiday";
  return "";
}

/** The marking screen for one day. */
export async function getAttendanceDayForUser(
  userId: string,
  orgCode: string,
  date: string,
): Promise<AttendanceDay | null> {
  if (!isIsoDate(date)) return null;

  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return null;

    const period = { from: date, to: date };
    const people = await loadPeople(tx, org.id);
    const marks = await loadMarks(tx, org.id, period);
    const leave = await loadApprovedLeave(tx, org.id, period);
    const holidays = await loadHolidays(tx, org.id, period);
    const hours = await loadWorkingDay(tx, org.id);
    const times = new Map(
      (
        await tx
          .select({
            staffId: attendanceRecords.staffId,
            timeIn: attendanceRecords.timeIn,
            timeOut: attendanceRecords.timeOut,
          })
          .from(attendanceRecords)
          .where(
            and(
              eq(attendanceRecords.organizationId, org.id),
              eq(attendanceRecords.workDate, date),
            ),
          )
      ).map((row) => [row.staffId, row]),
    );

    return {
      date,
      weeklyOff: isWeeklyOff(date),
      holiday: holidays.get(date) ?? "",
      workStartsAt: hours.workStartsAt,
      rows: people
        // People who have left stay visible on days they were marked.
        .filter((person) => person.status === "active" || marks.has(person.id))
        .map((person) => {
          const timeIn = times.get(person.id)?.timeIn ?? "";
          return {
            staffId: person.id,
            fullName: person.fullName,
            jobTitle: person.jobTitle,
            group: person.group,
            status: marks.get(person.id)?.get(date) ?? "",
            derived: derivedCell(person, date, leave.get(person.id), holidays),
            timeIn,
            timeOut: times.get(person.id)?.timeOut ?? "",
            lateMinutes: lateMinutes(
              timeIn,
              hours.workStartsAt,
              hours.lateAfterMinutes,
            ),
          };
        }),
    };
  });
}

/** Enter, change or clear marks for one day. */
export async function markAttendanceForUser(
  userId: string,
  orgCode: string,
  date: string,
  marks: AttendanceMark[],
): Promise<AttendanceDay> {
  if (!isIsoDate(date)) {
    throw new UserError("Select a valid date.");
  }
  if (date > appDateValue()) {
    throw new UserError("Attendance cannot be marked for a future date.");
  }
  for (const mark of marks) {
    if (mark.status !== "" && !isAttendanceStatus(mark.status)) {
      throw new UserError("Select a valid attendance mark.");
    }
  }

  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));

    const people = new Map(
      (await loadPeople(tx, org.id)).map((person) => [person.id, person]),
    );
    for (const mark of marks) {
      const person = people.get(mark.staffId);
      if (!person) throw new UserError("Staff member not found.");
      if (person.joinedOn && date < person.joinedOn) {
        throw new UserError(
          `${person.fullName} had not joined yet on that date.`,
        );
      }
    }

    // The sheet shows what each day's mark is. The log keeps what the sheet
    // cannot: what a mark was before it was changed, and that a day was
    // filled in after the day itself.
    const before = await loadMarks(tx, org.id, { from: date, to: date });
    const enteredLate: string[] = [];
    for (const mark of marks) {
      const was = before.get(mark.staffId)?.get(date) ?? "";
      if (was === mark.status) continue;
      if (!was) {
        if (date < appDateValue()) {
          enteredLate.push(people.get(mark.staffId)!.fullName);
        }
        continue;
      }
      await insertStaffActivityLog(tx, {
        organizationId: org.id,
        staffId: mark.staffId,
        category: "attendance",
        action: mark.status ? "changed" : "cleared",
        summary: mark.status ? "Attendance changed" : "Attendance mark removed",
        details: `${formatFormDate(date)}: ${markLabel(was)} → ${
          mark.status ? markLabel(mark.status) : "not marked"
        }`,
        referenceType: "attendance",
        referenceId: date,
        actorUserId: userId,
      });
    }
    if (enteredLate.length > 0) {
      await insertStaffActivityLog(tx, {
        organizationId: org.id,
        staffId: null,
        category: "attendance",
        action: "entered_late",
        summary: "Attendance entered after the day",
        details: `${formatFormDate(date)}: ${
          enteredLate.length <= 4
            ? enteredLate.join(", ")
            : `${enteredLate.length} people`
        }`,
        referenceType: "attendance",
        referenceId: date,
        actorUserId: userId,
      });
    }

    const cleared = marks.filter((mark) => mark.status === "");
    if (cleared.length > 0) {
      await tx.delete(attendanceRecords).where(
        and(
          eq(attendanceRecords.organizationId, org.id),
          eq(attendanceRecords.workDate, date),
          inArray(
            attendanceRecords.staffId,
            cleared.map((mark) => mark.staffId),
          ),
        ),
      );
    }

    const entered = marks.filter((mark) => mark.status !== "");
    if (entered.length > 0) {
      await tx
        .insert(attendanceRecords)
        .values(
          entered.map((mark) => ({
            organizationId: org.id,
            staffId: mark.staffId,
            workDate: date,
            status: mark.status,
            markedByUserId: userId,
          })),
        )
        .onConflictDoUpdate({
          target: [attendanceRecords.staffId, attendanceRecords.workDate],
          set: {
            status: sql`excluded.status`,
            markedByUserId: userId,
            updatedAt: new Date(),
          },
        });
      // Someone who was not at work has no time of coming in or leaving.
      await tx
        .update(attendanceRecords)
        .set({ timeIn: "", timeOut: "" })
        .where(
          and(
            eq(attendanceRecords.organizationId, org.id),
            eq(attendanceRecords.workDate, date),
            inArray(attendanceRecords.status, ["absent", "off"]),
          ),
        );
    }
  });

  const day = await getAttendanceDayForUser(userId, orgCode, date);
  if (!day) throw new UserError("Company not found.");
  return day;
}

/**
 * Note when someone came in and left. Someone not marked yet is marked
 * present by it: they were there to be timed.
 */
export async function setAttendanceTimesForUser(
  userId: string,
  orgCode: string,
  date: string,
  staffId: string,
  times: { timeIn: string; timeOut: string },
): Promise<AttendanceDay> {
  const timeIn = String(times.timeIn ?? "").trim();
  const timeOut = String(times.timeOut ?? "").trim();
  if (!isIsoDate(date) || date > appDateValue()) {
    throw new UserError("Select a valid date.");
  }
  if ((timeIn && !isClockTime(timeIn)) || (timeOut && !isClockTime(timeOut))) {
    throw new UserError("Enter the time as hours and minutes.");
  }
  if (timeIn && timeOut && timeOut <= timeIn) {
    throw new UserError("The time of leaving is after the time of coming in.");
  }

  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const person = (await loadPeople(tx, org.id)).find(
      (item) => item.id === staffId,
    );
    if (!person) throw new UserError("Staff member not found.");
    if (person.joinedOn && date < person.joinedOn) {
      throw new UserError(`${person.fullName} had not joined yet on that date.`);
    }

    const [mark] = await tx
      .select({ status: attendanceRecords.status })
      .from(attendanceRecords)
      .where(
        and(
          eq(attendanceRecords.staffId, staffId),
          eq(attendanceRecords.workDate, date),
        ),
      )
      .limit(1);
    if (mark && !WORKED_STATUSES.includes(mark.status)) {
      throw new UserError(
        `${person.fullName} is marked ${markLabel(mark.status)} on that day. Change the mark first.`,
      );
    }
    if (!mark && !timeIn && !timeOut) return;

    await tx
      .insert(attendanceRecords)
      .values({
        organizationId: org.id,
        staffId,
        workDate: date,
        status: "present",
        timeIn,
        timeOut,
        markedByUserId: userId,
      })
      .onConflictDoUpdate({
        target: [attendanceRecords.staffId, attendanceRecords.workDate],
        set: { timeIn, timeOut, updatedAt: new Date() },
      });
  });

  const day = await getAttendanceDayForUser(userId, orgCode, date);
  if (!day) throw new UserError("Company not found.");
  return day;
}

/* ----------------------------- public holidays ---------------------------- */

/** The company's public holidays of a year, in order. */
export async function listHolidaysForUser(
  userId: string,
  orgCode: string,
  year: string,
): Promise<CompanyHoliday[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access) || !/^\d{4}$/.test(year)) {
      return [];
    }
    const rows = await tx
      .select()
      .from(companyHolidays)
      .where(
        and(
          eq(companyHolidays.organizationId, org.id),
          gte(companyHolidays.holidayDate, `${year}-01-01`),
          lte(companyHolidays.holidayDate, `${year}-12-31`),
        ),
      )
      .orderBy(asc(companyHolidays.holidayDate));
    return rows.map((row) => ({
      id: row.id,
      date: row.holidayDate,
      name: row.name,
    }));
  });
}

/** Add a public holiday. Nobody needs a mark on that day. */
export async function addHolidayForUser(
  userId: string,
  orgCode: string,
  input: { date: string; name: string },
): Promise<CompanyHoliday[]> {
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  if (!isIsoDate(input.date)) throw new UserError("Select the day.");
  if (!name) throw new UserError("Say which holiday it is.");
  if (name.length > 80) throw new UserError("The name is too long.");

  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const [existing] = await tx
      .select({ name: companyHolidays.name })
      .from(companyHolidays)
      .where(
        and(
          eq(companyHolidays.organizationId, org.id),
          eq(companyHolidays.holidayDate, input.date),
        ),
      )
      .limit(1);
    if (existing) {
      throw new UserError(
        `${formatFormDate(input.date)} is already a holiday: ${existing.name}.`,
      );
    }
    await tx.insert(companyHolidays).values({
      organizationId: org.id,
      holidayDate: input.date,
      name,
    });
    await insertStaffActivityLog(tx, {
      organizationId: org.id,
      staffId: null,
      category: "attendance",
      action: "holiday_added",
      summary: "Public holiday added",
      details: `${formatFormDate(input.date)}: ${name}`,
      referenceType: "attendance",
      referenceId: input.date,
      actorUserId: userId,
    });
  });
  return listHolidaysForUser(userId, orgCode, input.date.slice(0, 4));
}

/** Take a public holiday off the calendar; the day needs marks again. */
export async function removeHolidayForUser(
  userId: string,
  orgCode: string,
  holidayId: string,
): Promise<CompanyHoliday[]> {
  const year = await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const [holiday] = isUuid(holidayId)
      ? await tx
          .select()
          .from(companyHolidays)
          .where(
            and(
              eq(companyHolidays.id, holidayId),
              eq(companyHolidays.organizationId, org.id),
            ),
          )
          .limit(1)
      : [];
    if (!holiday) throw new UserError("That holiday is no longer there.");
    await tx.delete(companyHolidays).where(eq(companyHolidays.id, holiday.id));
    await insertStaffActivityLog(tx, {
      organizationId: org.id,
      staffId: null,
      category: "attendance",
      action: "holiday_removed",
      summary: "Public holiday removed",
      details: `${formatFormDate(holiday.holidayDate)}: ${holiday.name}`,
      referenceType: "attendance",
      referenceId: holiday.holidayDate,
      actorUserId: userId,
    });
    return holiday.holidayDate.slice(0, 4);
  });
  return listHolidaysForUser(userId, orgCode, year);
}

/** When the company's working day starts, and how late is still on time. */
export async function loadWorkingDay(
  tx: DbTransaction,
  organizationId: string,
): Promise<{ workStartsAt: string; lateAfterMinutes: number }> {
  const [settings] = await tx
    .select({
      workStartsAt: organizationSettings.workStartsAt,
      lateAfterMinutes: organizationSettings.lateAfterMinutes,
    })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId))
    .limit(1);
  return {
    workStartsAt: settings?.workStartsAt || "08:00",
    lateAfterMinutes: settings?.lateAfterMinutes ?? 10,
  };
}

/** One person's month: a cell for every date. */
export type MonthAttendance = {
  staffId: string;
  fullName: string;
  group: AttendanceGroup;
  cells: AttendanceCell[];
};

/**
 * Everyone's attendance for a month: current staff who had joined by then,
 * plus anyone who was marked in it.
 */
export async function loadMonthAttendance(
  tx: DbTransaction,
  organizationId: string,
  month: string,
): Promise<{ dates: string[]; people: MonthAttendance[] }> {
  const dates = datesOfMonth(month);
  const period = { from: dates[0]!, to: dates.at(-1)! };
  const marks = await loadMarks(tx, organizationId, period);
  const leave = await loadApprovedLeave(tx, organizationId, period);
  const holidays = await loadHolidays(tx, organizationId, period);

  const people = (await loadPeople(tx, organizationId))
    .filter(
      (person) =>
        marks.has(person.id) ||
        (person.status === "active" &&
          (!person.joinedOn || person.joinedOn <= period.to)),
    )
    .map((person) => ({
      staffId: person.id,
      fullName: person.fullName,
      group: person.group,
      cells: dates.map<AttendanceCell>(
        (date) =>
          // A mark wins: someone back early from leave is simply present.
          marks.get(person.id)?.get(date) ??
          derivedCell(person, date, leave.get(person.id), holidays),
      ),
    }));
  return { dates, people };
}

/**
 * The days of a month, up to yesterday, on which somebody has no mark: the
 * sheet for the month is not complete until these are filled in.
 */
export async function getAttendanceGapsForUser(
  userId: string,
  orgCode: string,
  month: string,
): Promise<{ date: string; missing: number }[]> {
  if (!isIsoMonth(month)) return [];

  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];

    const today = appDateValue();
    const { dates, people } = await loadMonthAttendance(tx, org.id, month);
    return dates
      .map((date, index) => ({
        date,
        missing: people.filter((person) => person.cells[index] === "").length,
      }))
      .filter((day) => day.date < today && day.missing > 0);
  });
}

/** The monthly Employee Attendance Sheet for the workshop or the office. */
export async function getAttendanceSheetForUser(
  userId: string,
  orgCode: string,
  month: string,
  group: AttendanceGroup,
): Promise<AttendanceSheet | null> {
  if (!isIsoMonth(month)) return null;

  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return null;

    const { dates, people } = await loadMonthAttendance(tx, org.id, month);

    const [settings] = await tx
      .select({ notes: organizationSettings.attendanceSheetNotes })
      .from(organizationSettings)
      .where(eq(organizationSettings.organizationId, org.id))
      .limit(1);

    const rows = people
      .filter((person) => person.group === group)
      .map((person) => ({
        staffId: person.staffId,
        fullName: person.fullName,
        cells: person.cells,
        totals: attendanceTotals(person.cells),
      }));

    return {
      companyName: org.name,
      month,
      dates,
      group,
      rows,
      notes: (settings?.notes ?? "")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
    };
  });
}
