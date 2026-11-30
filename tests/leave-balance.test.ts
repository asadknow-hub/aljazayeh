/**
 * What annual leave people have in hand, and what happens when a leave
 * ends: Reception confirms the day the person was back.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import postgres from "postgres";
import {
  approveLeaveFully,
  leaveInput,
  makeSoleSignatory,
  PASSWORD,
  refused,
} from "./helpers";
import { getAdminDatabaseUrl } from "@/db/admin-env";
import { listStaffActivityLogsForUser } from "@/lib/activity/queries";
import { getAttendanceSheetForUser } from "@/lib/attendance/queries";
import { authenticateUser } from "@/lib/auth/authenticate";
import {
  getCompanySettingsForUser,
  saveCompanySettingsForUser,
} from "@/lib/company-settings/queries";
import { addDays } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import type { StaffRoleKey } from "@/lib/departments/catalog";
import { createOrganizationForUser } from "@/lib/org/queries";
import {
  createStaffForUser,
  createStaffLoginForUser,
} from "@/lib/staff/queries";
import {
  leaveBalanceOn,
  leaveDaysLate,
  leaveDaysTaken,
} from "@/lib/vacation/balance";
import {
  confirmLeaveReturnForUser,
  createVacationRequestForUser,
  getLeaveBalanceForUser,
  getLeaveDocumentForUser,
  getLeaveDraftContextForUser,
  listLeaveBalancesForUser,
  listOrgVacationRequestsForUser,
  setLeaveOpeningForUser,
} from "@/lib/vacation/queries";
import { awaitsReturn } from "@/lib/vacation/types";

const run = Date.now().toString(36);
const ORG = `bal-${run}`;
const TODAY = appDateValue();
const admin = postgres(getAdminDatabaseUrl(), { max: 1 });

let owner: string;
type Person = { userId: string; staffId: string };
let rita: Person;
let boss: Person;
let sam: Person;
/** Joined exactly a year ago. */
let welderId: string;
/** Nobody entered when he joined. */
let helperId: string;

async function addStaff(
  fullName: string,
  departmentKeys: StaffRoleKey[],
  joinedOn = "",
) {
  const staff = await createStaffForUser(owner, ORG, {
    fullName,
    email: "",
    phone: "",
    homeCountryContact: "",
    passportNumber: "",
    jobTitle: "",
    employeeCode: "",
    joinedOn,
    status: "active",
    notes: "",
    departmentKeys,
  });
  return staff.id;
}

async function addPerson(
  name: string,
  departmentKeys: StaffRoleKey[],
): Promise<Person> {
  const staffId = await addStaff(name, departmentKeys, addDays(TODAY, -900));
  const username = `${name.toLowerCase()}.${run}`;
  await createStaffLoginForUser(owner, ORG, staffId, {
    username,
    password: PASSWORD,
  });
  const login = await authenticateUser(username, PASSWORD);
  assert.ok(login);
  return { userId: login.userId, staffId };
}

/** Raise a leave and have it approved by everyone who signs. */
async function approvedLeave(
  staffId: string,
  from: number,
  to: number,
  leaveType: "annual" | "sick" = "annual",
) {
  const request = await createVacationRequestForUser(rita.userId, ORG, {
    ...leaveInput(staffId, addDays(TODAY, from), addDays(TODAY, to)),
    leaveType,
  });
  await approveLeaveFully(boss.userId, ORG, request.id);
  return request.id;
}

const balanceOf = async (staffId: string) =>
  (await listLeaveBalancesForUser(rita.userId, ORG)).find(
    (row) => row.staffId === staffId,
  )!;

before(async () => {
  const [row] =
    await admin`select id from users where is_platform_admin limit 1`;
  assert.ok(row, "run `npm run db:seed` first");
  owner = row.id;
  await createOrganizationForUser(owner, { name: "Leave Works", code: ORG });

  rita = await addPerson("Rita", ["reception"]);
  boss = await addPerson("Boss", ["management"]);
  sam = await addPerson("Sam", ["sales"]);
  await makeSoleSignatory(owner, ORG, boss);
  welderId = await addStaff("Khairul Islam", ["workers"], addDays(TODAY, -365));
  helperId = await addStaff("Jubair", ["workers"]);
});

after(async () => {
  await admin.end();
  await (
    globalThis as { postgresClient?: { end: () => Promise<void> } }
  ).postgresClient?.end();
});

describe("the arithmetic of leave", () => {
  const account = { from: "2025-01-01", opening: 5, perYear: 30, taken: 12 };

  test("a year of service earns the year's entitlement, day by day", () => {
    assert.deepEqual(leaveBalanceOn(account, "2026-01-01"), {
      earned: 30,
      taken: 12,
      balance: 23,
    });
    assert.equal(leaveBalanceOn(account, "2025-01-01")!.earned, 0);
    assert.equal(leaveBalanceOn(account, "2025-07-02")!.earned, 15);
    // Before the count starts nothing has been earned.
    assert.equal(leaveBalanceOn(account, "2024-06-01")!.earned, 0);
    assert.equal(leaveBalanceOn({ ...account, from: "" }, "2026-01-01"), null);
  });

  test("days taken and days late follow from the day of return", () => {
    const leave = {
      startDate: "2026-03-01",
      endDate: "2026-03-10",
      dayCount: 10,
      returnedOn: null as string | null,
    };
    assert.equal(leaveDaysTaken(leave), 10);
    assert.equal(leaveDaysLate(leave), 0);
    // Back on the day due.
    assert.equal(leaveDaysLate({ ...leave, returnedOn: "2026-03-11" }), 0);
    assert.equal(leaveDaysTaken({ ...leave, returnedOn: "2026-03-11" }), 10);
    // Three days late.
    assert.equal(leaveDaysLate({ ...leave, returnedOn: "2026-03-14" }), 3);
    assert.equal(leaveDaysTaken({ ...leave, returnedOn: "2026-03-14" }), 10);
    // Back after four days of the ten.
    assert.equal(leaveDaysTaken({ ...leave, returnedOn: "2026-03-05" }), 4);
    assert.equal(leaveDaysLate({ ...leave, returnedOn: "2026-03-05" }), 0);
  });
});

describe("annual leave in hand", () => {
  test("it is counted from the joining date; without one it cannot be worked out", async () => {
    const welder = await balanceOf(welderId);
    assert.deepEqual(
      [
        welder.from,
        welder.opening,
        welder.earned,
        welder.taken,
        welder.balance,
      ],
      [addDays(TODAY, -365), 0, 30, 0, 30],
    );
    const helper = await balanceOf(helperId);
    assert.equal(helper.balance, null);
    assert.deepEqual(await listLeaveBalancesForUser(sam.userId, ORG), []);
  });

  test("approved annual leave is taken off; other leave and requests not yet approved are not", async () => {
    await approvedLeave(welderId, -200, -191);
    assert.equal((await balanceOf(welderId)).balance, 20);

    await approvedLeave(welderId, -150, -148, "sick");
    await createVacationRequestForUser(
      rita.userId,
      ORG,
      leaveInput(welderId, addDays(TODAY, 40), addDays(TODAY, 44)),
    );
    const row = await balanceOf(welderId);
    assert.deepEqual([row.taken, row.balance], [10, 20]);
  });

  test("the leave form starts with what is in hand on the first day of the leave", async () => {
    const context = await getLeaveDraftContextForUser(rita.userId, ORG);
    const welder = context!.employees.find((item) => item.id === welderId)!;
    assert.deepEqual(welder.leaveAccount, {
      from: addDays(TODAY, -365),
      opening: 0,
      perYear: 30,
      taken: 10,
    });
    // In 73 days a fifth of a year more has been earned: 6 days.
    assert.equal(
      leaveBalanceOn(welder.leaveAccount, addDays(TODAY, 73))!.balance,
      26,
    );
  });

  test("a balance brought forward starts the count afresh on its day", async () => {
    await refused(
      setLeaveOpeningForUser(rita.userId, ORG, welderId, {
        balance: "8",
        asOf: addDays(TODAY, -73),
      }),
      /permission/,
    );
    await refused(
      setLeaveOpeningForUser(owner, ORG, welderId, { balance: "8", asOf: "" }),
      /on which day/,
    );
    await refused(
      setLeaveOpeningForUser(owner, ORG, welderId, {
        balance: "8",
        asOf: addDays(TODAY, 5),
      }),
      /the day the balance was counted on/,
    );

    const row = await setLeaveOpeningForUser(owner, ORG, welderId, {
      balance: "8",
      asOf: addDays(TODAY, -73),
    });
    // 8 in hand then, 6 earned since; the leave before that day is behind it.
    assert.deepEqual(
      [row.from, row.opening, row.earned, row.taken, row.balance],
      [addDays(TODAY, -73), 8, 6, 0, 14],
    );
    assert.equal(
      (await getLeaveBalanceForUser(owner, ORG, welderId))!.balance,
      14,
    );
    assert.equal(
      await getLeaveBalanceForUser(rita.userId, ORG, welderId),
      null,
    );

    // It also gives someone with no joining date a balance.
    const helper = await setLeaveOpeningForUser(owner, ORG, helperId, {
      balance: "12.5",
      asOf: TODAY,
    });
    assert.equal(helper.balance, 12.5);

    // Cleared, the count goes back to the joining date.
    const back = await setLeaveOpeningForUser(owner, ORG, welderId, {
      balance: "0",
      asOf: "",
    });
    assert.deepEqual([back.from, back.balance], [addDays(TODAY, -365), 20]);
  });

  test("the company sets how many days a year of service earns", async () => {
    const settings = (await getCompanySettingsForUser(owner, ORG))!;
    assert.equal(settings.annualLeaveDays, "30");
    await refused(
      saveCompanySettingsForUser(owner, ORG, {
        ...settings,
        annualLeaveDays: "400",
      }),
      /whole number up to 90/,
    );
    await saveCompanySettingsForUser(owner, ORG, {
      ...settings,
      annualLeaveDays: "22",
    });
    assert.deepEqual(
      [(await balanceOf(welderId)).earned, (await balanceOf(welderId)).balance],
      [22, 12],
    );
    await saveCompanySettingsForUser(owner, ORG, settings);
  });
});

describe("back from leave", () => {
  let lateId: string;
  let earlyId: string;
  const view = async (id: string) =>
    (await listOrgVacationRequestsForUser(rita.userId, ORG)).find(
      (item) => item.id === id,
    )!;
  const confirm = (person: Person, id: string, days: number, note = "") =>
    confirmLeaveReturnForUser(person.userId, ORG, id, {
      returnedOn: addDays(TODAY, days),
      note,
    });

  before(async () => {
    // Due back four days ago.
    lateId = await approvedLeave(helperId, -14, -5);
    // On leave until tomorrow.
    earlyId = await approvedLeave(welderId, -8, 1);
  });

  test("a leave that has ended waits for its return to be confirmed", async () => {
    assert.equal(awaitsReturn(await view(lateId), TODAY), true);
    // Still away: nothing to confirm yet.
    assert.equal(awaitsReturn(await view(earlyId), TODAY), false);
  });

  test("Reception confirms it, with a day that makes sense", async () => {
    await refused(confirm(sam, lateId, -2), /permission/);
    await refused(confirm(rita, lateId, 1), /the day they were back/);
    await refused(confirm(rita, lateId, -14), /before the leave started/);
    const pending = (
      await listOrgVacationRequestsForUser(rita.userId, ORG)
    ).find((item) => item.status === "pending")!;
    await refused(
      confirm(rita, pending.id, 0),
      /Only approved leave has a return to confirm/,
    );
  });

  test("back after the day due is recorded as late", async () => {
    const updated = await confirm(rita, lateId, -2, "Flight delayed");
    assert.equal(updated.returnedOn, addDays(TODAY, -2));
    assert.equal(updated.daysLate, 2);
    assert.equal(updated.daysTaken, 10);
    assert.equal(awaitsReturn(updated, TODAY), false);

    const [line] = await listStaffActivityLogsForUser(owner, ORG);
    assert.equal(line!.summary, "Back from leave 2 days late");
    assert.equal(line!.staffName, "Jubair");
    assert.equal(line!.actorName, "Rita");
    assert.match(line!.details, /Flight delayed$/);
  });

  test("back early gives the unused days back, and the sheet shows work again", async () => {
    assert.equal((await balanceOf(welderId)).taken, 20);
    const updated = await confirm(rita, earlyId, -2);
    // Away six of the ten days.
    assert.equal(updated.daysTaken, 6);
    assert.equal(updated.daysLate, 0);
    assert.equal((await balanceOf(welderId)).taken, 16);

    const month = addDays(TODAY, -3).slice(0, 7);
    const sheet = await getAttendanceSheetForUser(
      rita.userId,
      ORG,
      month,
      "workers",
    );
    const welder = sheet!.rows.find((row) => row.staffId === welderId)!;
    const cell = (days: number) => {
      const date = addDays(TODAY, days);
      return date.slice(0, 7) === month
        ? welder.cells[sheet!.dates.indexOf(date)]
        : "other month";
    };
    assert.ok(["vacation", "other month"].includes(cell(-3) as string));
    // From the day he was back, the days need marks like any other.
    assert.ok(["", "other month"].includes(cell(-2) as string));
  });

  test("the next leave form shows the day he was actually back", async () => {
    const next = await createVacationRequestForUser(
      rita.userId,
      ORG,
      leaveInput(helperId, addDays(TODAY, 60), addDays(TODAY, 64)),
    );
    const form = await getLeaveDocumentForUser(rita.userId, ORG, next.id);
    assert.equal(form!.employee.previousReturn, addDays(TODAY, -2));
  });
});
