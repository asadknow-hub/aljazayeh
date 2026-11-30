import { weekdayOf } from "@/lib/datetime/calendar";

/**
 * Attendance as kept on the company's monthly "Employee Attendance Sheet":
 * one mark per person per day.
 */

/** How a mark is counted in the monthly totals. */
type Counts = "present" | "absent" | "half";

/** Marks Reception enters. `code` is what the printed sheet shows. */
export const ATTENDANCE_STATUSES = [
  { key: "present", code: "P", label: "Present", counts: "present" },
  { key: "absent", code: "A", label: "Absent", counts: "absent" },
  { key: "half_day", code: "HF", label: "Half day", counts: "half" },
  { key: "md", code: "MD", label: "MD", counts: "present" },
  { key: "off", code: "OFF", label: "Off", counts: "present" },
] as const satisfies readonly {
  key: string;
  code: string;
  label: string;
  counts: Counts;
}[];

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]["key"];

/**
 * What a day shows on the sheet. Besides an entered mark it can be worked
 * out from other records: an approved leave, a date before the person
 * joined (both count as absent days), or a public holiday, which counts as
 * a day off. Empty means not marked yet.
 */
export type AttendanceCell =
  | AttendanceStatus
  | "vacation"
  | "not_joined"
  | "holiday"
  | "";

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return ATTENDANCE_STATUSES.some((status) => status.key === value);
}

export function attendanceCode(cell: AttendanceCell): string {
  if (cell === "vacation") return "VACATION";
  if (cell === "not_joined") return "NEW JOIN";
  if (cell === "holiday") return "PH";
  return ATTENDANCE_STATUSES.find((status) => status.key === cell)?.code ?? "";
}

function cellCounts(cell: AttendanceCell): Counts | null {
  if (cell === "") return null;
  if (cell === "vacation" || cell === "not_joined") return "absent";
  if (cell === "holiday") return "present";
  return ATTENDANCE_STATUSES.find((status) => status.key === cell)!.counts;
}

export type AttendanceTotals = {
  present: number;
  absent: number;
  half: number;
};

export function attendanceTotals(cells: AttendanceCell[]): AttendanceTotals {
  const totals = { present: 0, absent: 0, half: 0 };
  for (const cell of cells) {
    const counts = cellCounts(cell);
    if (counts) totals[counts] += 1;
  }
  return totals;
}

/** The sheet is kept separately for the workshop and for the office. */
export const ATTENDANCE_GROUPS = [
  { key: "workers", label: "Workers" },
  { key: "office", label: "Office staff" },
] as const;

export type AttendanceGroup = (typeof ATTENDANCE_GROUPS)[number]["key"];

export function isAttendanceGroup(value: string): value is AttendanceGroup {
  return ATTENDANCE_GROUPS.some((group) => group.key === value);
}

/* ---------------------------------- times ---------------------------------- */

const minutesOf = (time: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

export function isClockTime(value: string): boolean {
  return minutesOf(value) !== null;
}

/**
 * How many minutes after the start of the working day someone came in. A
 * few minutes are allowed; within them the person is on time.
 */
export function lateMinutes(
  timeIn: string,
  workStartsAt: string,
  allowedMinutes: number,
): number {
  const arrived = minutesOf(timeIn);
  const starts = minutesOf(workStartsAt);
  if (arrived === null || starts === null) return 0;
  const late = arrived - starts;
  return late > allowedMinutes ? late : 0;
}

/** Marks that mean the person was at work, so times make sense. */
export const WORKED_STATUSES: readonly string[] = ["present", "half_day", "md"];

/** A public holiday the company keeps. */
export type CompanyHoliday = { id: string; date: string; name: string };

/* -------------------------------- calendar -------------------------------- */

/** Friday is the weekly day off. */
const WEEKLY_OFF_WEEKDAY = 5;

export function isWeeklyOff(date: string): boolean {
  return weekdayOf(date) === WEEKLY_OFF_WEEKDAY;
}

/** "2026-10" → "OCTOBER 2026", as printed in the sheet title. */
export function monthTitle(month: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })
    .format(new Date(`${month}-01T00:00:00Z`))
    .toUpperCase();
}

/** "2026-10-02" → "2/10/2026", as printed in the sheet's column headings. */
export function sheetDateLabel(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day}/${month}/${year}`;
}

/* ---------------------------------- views --------------------------------- */

/** One person on the daily marking screen. */
export type AttendanceDayRow = {
  staffId: string;
  fullName: string;
  jobTitle: string;
  group: AttendanceGroup;
  /** The mark entered for this day, if any. */
  status: AttendanceStatus | "";
  /** Why the day is already accounted for without a mark. */
  derived: "vacation" | "not_joined" | "holiday" | "";
  /** When they came in and left, HH:MM; empty if not noted. */
  timeIn: string;
  timeOut: string;
  /** Minutes after the start of the working day; 0 if on time. */
  lateMinutes: number;
};

export type AttendanceDay = {
  date: string;
  weeklyOff: boolean;
  /** The public holiday that falls on this day, if any. */
  holiday: string;
  /** When the working day starts, HH:MM. */
  workStartsAt: string;
  rows: AttendanceDayRow[];
};

export type AttendanceMark = {
  staffId: string;
  /** Empty clears the mark. */
  status: AttendanceStatus | "";
};

export type AttendanceSheetRow = {
  staffId: string;
  fullName: string;
  /** One cell per date of the month. */
  cells: AttendanceCell[];
  totals: AttendanceTotals;
};

export type AttendanceSheet = {
  companyName: string;
  month: string;
  dates: string[];
  group: AttendanceGroup;
  rows: AttendanceSheetRow[];
  /** Notes printed under the sheet. */
  notes: string[];
};
