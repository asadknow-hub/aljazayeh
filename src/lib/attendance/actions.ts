"use server";

import { runAction } from "@/lib/actions/result";
import { revalidateCompanyPages } from "@/lib/actions/revalidate";
import {
  addHolidayForUser,
  getAttendanceDayForUser,
  listHolidaysForUser,
  markAttendanceForUser,
  removeHolidayForUser,
  setAttendanceTimesForUser,
} from "@/lib/attendance/queries";
import type { AttendanceMark } from "@/lib/attendance/types";
import { requireSession } from "@/lib/auth/session";
import { UserError } from "@/lib/errors";

/** Load the marking screen for another day. */
export async function getAttendanceDayAction(orgCode: string, date: string) {
  return runAction(async () => {
    const session = await requireSession();
    const day = await getAttendanceDayForUser(session.userId, orgCode, date);
    if (!day) throw new UserError("Select a valid date.");
    return day;
  });
}

export async function markAttendanceAction(
  orgCode: string,
  date: string,
  marks: AttendanceMark[],
) {
  return runAction(async () => {
    const session = await requireSession();
    const day = await markAttendanceForUser(
      session.userId,
      orgCode,
      date,
      marks,
    );
    revalidateCompanyPages();
    return day;
  });
}

/** Note when someone came in and left on a day. */
export async function setAttendanceTimesAction(
  orgCode: string,
  date: string,
  staffId: string,
  times: { timeIn: string; timeOut: string },
) {
  return runAction(async () => {
    const session = await requireSession();
    const day = await setAttendanceTimesForUser(
      session.userId,
      orgCode,
      date,
      staffId,
      times,
    );
    revalidateCompanyPages();
    return day;
  });
}

export async function listHolidaysAction(orgCode: string, year: string) {
  return runAction(async () => {
    const session = await requireSession();
    return listHolidaysForUser(session.userId, orgCode, year);
  });
}

export async function addHolidayAction(
  orgCode: string,
  input: { date: string; name: string },
) {
  return runAction(async () => {
    const session = await requireSession();
    const holidays = await addHolidayForUser(session.userId, orgCode, input);
    revalidateCompanyPages();
    return holidays;
  });
}

export async function removeHolidayAction(orgCode: string, holidayId: string) {
  return runAction(async () => {
    const session = await requireSession();
    const holidays = await removeHolidayForUser(
      session.userId,
      orgCode,
      holidayId,
    );
    revalidateCompanyPages();
    return holidays;
  });
}
