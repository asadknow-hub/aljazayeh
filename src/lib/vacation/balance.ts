import { daysInclusive } from "@/lib/datetime/calendar";

/**
 * Annual leave is earned day by day: a year of service earns the company's
 * yearly entitlement. What a person has in hand is what they brought
 * forward, plus what they have earned since, less the annual leave that has
 * been approved for them. Other kinds of leave do not use it up.
 */
export type LeaveAccount = {
  /**
   * The day the count starts: the day a balance was brought forward, or the
   * joining date. Empty if neither is known, and then there is no balance.
   */
  from: string;
  /** Days in hand on that day. */
  opening: number;
  /** Days a year of service earns. */
  perYear: number;
  /** Approved annual leave starting on or after `from`, in days taken. */
  taken: number;
};

export type LeaveBalance = { earned: number; taken: number; balance: number };

const round1 = (value: number) => Math.round(value * 10) / 10;

/** What a person has in hand on a day; null if the count cannot start. */
export function leaveBalanceOn(
  account: LeaveAccount,
  date: string,
): LeaveBalance | null {
  if (!account.from || !date) return null;
  const served =
    date > account.from ? daysInclusive(account.from, date) - 1 : 0;
  const earned = round1((served * account.perYear) / 365);
  return {
    earned,
    taken: account.taken,
    balance: round1(account.opening + earned - account.taken),
  };
}

/**
 * Days of a leave actually taken: all of it, unless the person was back on
 * duty before it ended.
 */
export function leaveDaysTaken(leave: {
  startDate: string;
  endDate: string;
  dayCount: number;
  returnedOn: string | null;
}): number {
  if (!leave.returnedOn || leave.returnedOn > leave.endDate)
    return leave.dayCount;
  return Math.max(0, daysInclusive(leave.startDate, leave.returnedOn) - 1);
}

/** Days someone came back after the day they were due; 0 if on time. */
export function leaveDaysLate(leave: {
  endDate: string;
  returnedOn: string | null;
}): number {
  if (!leave.returnedOn) return 0;
  const late = daysInclusive(leave.endDate, leave.returnedOn) - 2;
  return late > 0 ? late : 0;
}
