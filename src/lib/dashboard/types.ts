import type { StaffActivityLogView } from "@/lib/activity/types";

/** The jobs the person may see, counted for the dashboard. */
export type JobFigures = {
  /** "company": every job. "department": those with the person's departments. */
  scope: "company" | "department";
  open: number;
  /** Open after the date the customer needs them by. */
  overdue: number;
  /** Open with nobody handling them. */
  unassigned: number;
  /** What the open jobs come to, in AED. */
  openValue: number;
  completedThisMonth: number;
  /** Open jobs at each step, in the order of the process. */
  bySteps: { key: string; label: string; count: number }[];
  /** The last six months, oldest first. */
  byMonth: {
    month: string;
    label: string;
    opened: number;
    completed: number;
  }[];
};

/** Today's attendance, as Reception has marked it so far. */
export type AttendanceFigures = {
  total: number;
  marked: number;
  present: number;
  absent: number;
  onLeave: number;
  late: number;
  /** The public holiday today is, if it is one. */
  holiday: string;
  weeklyOff: boolean;
  /** This month so far, in days over everyone. */
  month: { present: number; absent: number; half: number; leave: number };
  /** Staff papers that have run out or will within 60 days. */
  documentsRunningOut: number;
};

export type Dashboard = {
  /** Today in the company's time zone, YYYY-MM-DD, and the hour of the day. */
  today: string;
  hour: number;
  /** Null for someone who works with no jobs. */
  jobs: JobFigures | null;
  /** Null for someone who does not keep or oversee attendance. */
  attendance: AttendanceFigures | null;
  /** The latest lines of the activity log; empty for who may not read it. */
  activity: StaffActivityLogView[];
};
