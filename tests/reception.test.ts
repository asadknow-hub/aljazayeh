/**
 * Reception's work as a whole: the visitor and call register, where a
 * visitor's inquiry goes, and what the activity log keeps of everything
 * Reception does.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import postgres from "postgres";
import { namePositions, PASSWORD, PIN, refused } from "./helpers";
import { getAdminDatabaseUrl } from "@/db/admin-env";
import { listStaffActivityLogsForUser } from "@/lib/activity/queries";
import {
  getAttendanceGapsForUser,
  markAttendanceForUser,
} from "@/lib/attendance/queries";
import { authenticateUser } from "@/lib/auth/authenticate";
import { appDateValue } from "@/lib/datetime/format";
import type { StaffRoleKey } from "@/lib/departments/catalog";
import {
  createApprovalFormForUser,
  signApprovalFormForUser,
} from "@/lib/forms/queries";
import {
  assignInquiryForUser,
  getInquiryForUser,
  listInquiryTasksForUser,
  listUnassignedInquiriesForUser,
} from "@/lib/inquiries/queries";
import { createOrganizationForUser } from "@/lib/org/queries";
import { getStaffMonthReportForUser } from "@/lib/reception/report";
import { setApprovalPinForUser } from "@/lib/signoffs/credentials";
import {
  createStaffForUser,
  createStaffLoginForUser,
  listStaffForUser,
  updateStaffSalaryForUser,
} from "@/lib/staff/queries";
import {
  createVisitorLogForUser,
  listVisitorLogsForUser,
  removeVisitorLogForUser,
  updateVisitorLogForUser,
} from "@/lib/visitors/queries";
import type { VisitorLogInput } from "@/lib/visitors/types";

const run = Date.now().toString(36);
const ORG = `rec-${run}`;
const admin = postgres(getAdminDatabaseUrl(), { max: 1 });

let owner: string;
type Person = { userId: string; staffId: string };
const people = {} as Record<
  "rita" | "adam" | "amal" | "tina" | "abu" | "didar",
  Person
>;
let welderId: string;

async function addStaff(fullName: string, departmentKeys: StaffRoleKey[]) {
  const staff = await createStaffForUser(owner, ORG, {
    fullName,
    email: "",
    phone: "",
    homeCountryContact: "",
    passportNumber: "",
    jobTitle: "",
    employeeCode: "",
    joinedOn: "",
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
  const staffId = await addStaff(name, departmentKeys);
  const username = `${name.toLowerCase()}.${run}`;
  await createStaffLoginForUser(owner, ORG, staffId, {
    username,
    password: PASSWORD,
  });
  const login = await authenticateUser(username, PASSWORD);
  assert.ok(login);
  await setApprovalPinForUser(login.userId, { password: PASSWORD, pin: PIN });
  return { userId: login.userId, staffId };
}

const visitor = (patch: Partial<VisitorLogInput> = {}): VisitorLogInput => ({
  kind: "visit",
  fullName: "Mr. Anwar",
  company: "",
  phone: "",
  toSee: "",
  visitDate: "2026-02-10",
  visitTime: "09:15",
  purpose: "general_visit",
  notes: "",
  ...patch,
});

/** The newest lines of the log, as "category/action: summary | details". */
const log = async (count: number) =>
  (await listStaffActivityLogsForUser(owner, ORG))
    .slice(0, count)
    .map(
      (item) =>
        `${item.category}/${item.action}: ${item.summary} | ${item.details}`,
    );

before(async () => {
  const [row] =
    await admin`select id from users where is_platform_admin limit 1`;
  assert.ok(row, "run `npm run db:seed` first");
  owner = row.id;
  await createOrganizationForUser(owner, {
    name: "Front Desk Works",
    code: ORG,
  });

  people.rita = await addPerson("Rita", ["reception"]);
  people.adam = await addPerson("Adam", ["admin"]);
  people.amal = await addPerson("Amal", ["admin"]);
  people.tina = await addPerson("Tina", ["accounts"]);
  people.abu = await addPerson("Abu", ["management"]);
  people.didar = await addPerson("Didar", ["management"]);
  welderId = await addStaff("Khairul Islam", ["workers"]);

  await namePositions(owner, ORG, {
    Admin: people.adam,
    Accountant: people.tina,
    "CEO & Managing Partner": people.abu,
    "Managing Director": people.didar,
  });
});

after(async () => {
  await admin.end();
  await (
    globalThis as { postgresClient?: { end: () => Promise<void> } }
  ).postgresClient?.end();
});

describe("the visitor and call register", () => {
  let visitId: string;
  let callId: string;

  test("only Reception keeps it; a name is needed and nothing is logged ahead of time", async () => {
    await refused(
      createVisitorLogForUser(people.adam.userId, ORG, visitor()),
      /permission/,
    );
    await refused(
      createVisitorLogForUser(
        people.rita.userId,
        ORG,
        visitor({ kind: "call", fullName: " " }),
      ),
      /caller's name/,
    );
    await refused(
      createVisitorLogForUser(
        people.rita.userId,
        ORG,
        visitor({ visitDate: "2099-01-01" }),
      ),
      /ahead of time/,
    );
    assert.deepEqual(await listVisitorLogsForUser(people.adam.userId, ORG), []);
  });

  test("a visit and a call are kept with who, from where, and to see whom", async () => {
    const visit = await createVisitorLogForUser(
      people.rita.userId,
      ORG,
      visitor({
        company: "  Barton   Engineering ",
        phone: "050 123 4567",
        toSee: "Adam",
        notes: "Brought drawings",
      }),
    );
    visitId = visit.id;
    assert.equal(visit.company, "Barton Engineering");
    assert.equal(visit.loggedByName, "Rita");
    assert.equal(visit.inquiry, null);

    const call = await createVisitorLogForUser(
      people.rita.userId,
      ORG,
      visitor({
        kind: "call",
        fullName: "Ms. Hind",
        purpose: "progress_update",
        visitTime: "11:40",
      }),
    );
    callId = call.id;
    assert.deepEqual(
      (await listVisitorLogsForUser(people.rita.userId, ORG)).map((item) => [
        item.kind,
        item.fullName,
      ]),
      [
        ["call", "Ms. Hind"],
        ["visit", "Mr. Anwar"],
      ],
    );
    assert.deepEqual(await log(2), [
      "visitor/logged: Phone call: Ms. Hind | Progress Update",
      "visitor/logged: Walk-in visitor: Mr. Anwar | Barton Engineering · 050 123 4567 · General Visit · to see Adam",
    ]);
  });

  test("an entry is corrected, and the log says so", async () => {
    const corrected = await updateVisitorLogForUser(
      people.rita.userId,
      ORG,
      callId,
      visitor({
        kind: "call",
        fullName: "Ms. Hind Al Ali",
        purpose: "progress_update",
        visitTime: "11:40",
        phone: "04 555 0100",
      }),
    );
    assert.equal(corrected.fullName, "Ms. Hind Al Ali");
    assert.deepEqual(await log(1), [
      "visitor/corrected: Phone call: Ms. Hind Al Ali | 04 555 0100 · Progress Update",
    ]);
    await refused(
      updateVisitorLogForUser(people.adam.userId, ORG, callId, visitor()),
      /permission/,
    );
  });

  test("an entry made by mistake is removed; the log keeps who removed it", async () => {
    await removeVisitorLogForUser(people.rita.userId, ORG, callId);
    assert.deepEqual(
      (await listVisitorLogsForUser(people.rita.userId, ORG)).map(
        (item) => item.id,
      ),
      [visitId],
    );
    const [line] = await listStaffActivityLogsForUser(owner, ORG);
    assert.equal(line!.action, "removed");
    assert.equal(line!.actorName, "Rita");
    assert.equal(line!.staffName, "");
    await refused(
      removeVisitorLogForUser(people.rita.userId, ORG, callId),
      /no longer there/,
    );
  });
});

describe("a visitor's inquiry", () => {
  let visitorId: string;
  let inquiryId: string;

  test("starts in the department that handles new inquiries, with the visitor's details on it", async () => {
    const logged = await createVisitorLogForUser(
      people.rita.userId,
      ORG,
      visitor({
        kind: "call",
        fullName: "Mr. Nazmul",
        company: "Gulf Marine Services",
        phone: "055 987 6543",
        purpose: "inquiry",
        notes: "Handrail for a jetty, 40 m",
      }),
    );
    visitorId = logged.id;
    assert.ok(logged.inquiry);
    inquiryId = logged.inquiry.id;
    assert.equal(
      logged.inquiry.state,
      "Step 1 · Inquiry · waiting in Admin, not taken yet",
    );
    // Reception follows it here but cannot open the job itself.
    assert.equal(logged.inquiry.href, null);

    const inquiry = await getInquiryForUser(people.adam.userId, ORG, inquiryId);
    assert.ok(inquiry);
    assert.equal(inquiry.customerName, "Gulf Marine Services");
    assert.equal(inquiry.contact, "055 987 6543");
    assert.deepEqual(
      {
        person: inquiry.steps[0]!.fields.contactPerson,
        via: inquiry.steps[0]!.fields.receivedVia,
        details: inquiry.steps[0]!.fields.details,
      },
      {
        person: "Mr. Nazmul",
        via: "phone",
        details: "Handrail for a jetty, 40 m",
      },
    );
    assert.equal(inquiry.source, "reception_visitor");
  });

  test("it waits on the home screen of everyone in that department until one of them takes it", async () => {
    for (const person of [people.adam, people.amal]) {
      assert.deepEqual(
        (await listUnassignedInquiriesForUser(person.userId, ORG)).map(
          (item) => item.id,
        ),
        [inquiryId],
      );
    }
    // Not for Reception, Accounts, or an owner who works in no department.
    for (const person of [people.rita, people.tina, people.abu]) {
      assert.deepEqual(
        await listUnassignedInquiriesForUser(person.userId, ORG),
        [],
      );
    }

    await assignInquiryForUser(
      people.amal.userId,
      ORG,
      inquiryId,
      people.amal.staffId,
    );
    assert.deepEqual(
      await listUnassignedInquiriesForUser(people.adam.userId, ORG),
      [],
    );
    assert.deepEqual(
      (await listInquiryTasksForUser(people.amal.userId, ORG)).map(
        (task) => task.inquiry.id,
      ),
      [inquiryId],
    );
  });

  test("Reception sees how far it has got, and the entry stays on the register", async () => {
    const [entry] = await listVisitorLogsForUser(people.rita.userId, ORG);
    assert.equal(entry!.id, visitorId);
    assert.equal(entry!.inquiry!.state, "Step 1 · Inquiry · with Amal");
    assert.equal(entry!.inquiry!.open, true);

    await refused(
      removeVisitorLogForUser(people.rita.userId, ORG, visitorId),
      /started an inquiry and stays on the register/,
    );
    await refused(
      updateVisitorLogForUser(
        people.rita.userId,
        ORG,
        visitorId,
        visitor({ purpose: "general_visit" }),
      ),
      /its purpose stays Inquiry/,
    );
  });

  test("a visit that turns out to be an inquiry starts one when it is corrected", async () => {
    const visit = await createVisitorLogForUser(
      people.rita.userId,
      ORG,
      visitor({ fullName: "Walk-in Ali" }),
    );
    assert.equal(visit.inquiry, null);
    const turned = await updateVisitorLogForUser(
      people.rita.userId,
      ORG,
      visit.id,
      visitor({ fullName: "Walk-in Ali", purpose: "inquiry" }),
    );
    assert.ok(turned.inquiry);
    const inquiry = await getInquiryForUser(
      people.adam.userId,
      ORG,
      turned.inquiry.id,
    );
    assert.equal(inquiry!.customerName, "Walk-in Ali");
    assert.equal(inquiry!.steps[0]!.fields.receivedVia, "walk_in");
  });
});

describe("what the activity log keeps of Reception's work", () => {
  const today = appDateValue();
  const mark = (date: string, status: "present" | "absent" | "half_day" | "") =>
    markAttendanceForUser(people.rita.userId, ORG, date, [
      { staffId: welderId, status },
    ]);

  test("marking today is on the sheet, not in the log", async () => {
    const before = (await listStaffActivityLogsForUser(owner, ORG)).length;
    await mark(today, "present");
    assert.equal(
      (await listStaffActivityLogsForUser(owner, ORG)).length,
      before,
    );
  });

  test("a mark that is changed or removed is logged with what it was", async () => {
    await mark(today, "absent");
    const [changed] = await listStaffActivityLogsForUser(owner, ORG);
    assert.equal(changed!.staffName, "Khairul Islam");
    assert.equal(changed!.actorName, "Rita");
    assert.equal(changed!.summary, "Attendance changed");
    assert.match(changed!.details, /: Present → Absent$/);

    await mark(today, "");
    const [cleared] = await listStaffActivityLogsForUser(owner, ORG);
    assert.equal(cleared!.summary, "Attendance mark removed");
    assert.match(cleared!.details, /: Absent → not marked$/);
  });

  test("a day filled in afterwards is one line, however many people", async () => {
    const before = (await listStaffActivityLogsForUser(owner, ORG)).length;
    await markAttendanceForUser(people.rita.userId, ORG, "2026-02-09", [
      { staffId: welderId, status: "present" },
      { staffId: people.adam.staffId, status: "present" },
      { staffId: people.amal.staffId, status: "absent" },
    ]);
    const lines = await listStaffActivityLogsForUser(owner, ORG);
    assert.equal(lines.length, before + 1);
    assert.equal(lines[0]!.summary, "Attendance entered after the day");
    assert.equal(lines[0]!.details, "09-02-2026: Khairul Islam, Adam, Amal");
    assert.equal(lines[0]!.staffName, "");
  });

  test("a form is logged when it is raised, at each signature, and when it is rejected", async () => {
    const fine = await createApprovalFormForUser(
      people.rita.userId,
      ORG,
      "fine_notice",
      {
        staffId: welderId,
        fields: { reason: "been late", amount: "50" },
        lines: [],
      },
    );
    await signApprovalFormForUser(people.adam.userId, ORG, fine.id, {
      pin: PIN,
      decision: "approved",
      remarks: "",
    });
    await signApprovalFormForUser(people.tina.userId, ORG, fine.id, {
      pin: PIN,
      decision: "rejected",
      remarks: "No proof attached",
    });
    const lines = (await listStaffActivityLogsForUser(owner, ORG)).slice(0, 3);
    assert.deepEqual(
      lines.map((item) => [
        item.action,
        item.status,
        item.staffName,
        item.actorName,
        item.details,
      ]),
      [
        ["rejected", "rejected", "Khairul Islam", "Tina", "No proof attached"],
        ["signed", "pending", "Khairul Islam", "Adam", ""],
        ["raised", "pending", "Khairul Islam", "Rita", ""],
      ],
    );
    assert.ok(
      lines.every((item) => item.summary === `Fine Notice ${fine.referenceNo}`),
    );
  });

  test("the log is read by those who run the company, not by Reception", async () => {
    assert.deepEqual(
      await listStaffActivityLogsForUser(people.rita.userId, ORG),
      [],
    );
    assert.ok(
      (await listStaffActivityLogsForUser(people.abu.userId, ORG)).length > 0,
    );
  });
});

describe("the month on one sheet", () => {
  const MONTH = "2025-05";
  const sign = (person: Person, formId: string) =>
    signApprovalFormForUser(person.userId, ORG, formId, {
      pin: PIN,
      decision: "approved",
      remarks: "",
    });
  const row = async (reader: Person, month = MONTH) => {
    const report = await getStaffMonthReportForUser(reader.userId, ORG, month);
    assert.ok(report);
    return {
      report,
      welder: report.rows.find((item) => item.staffId === welderId)!,
    };
  };

  before(async () => {
    await updateStaffSalaryForUser(owner, ORG, welderId, {
      salaryAmount: "1800",
      salaryCurrency: "AED",
      payFrequency: "monthly",
      lastSalaryPaidOn: "",
      salaryNotes: "",
    });
    const mark = (
      date: string,
      status: "present" | "absent" | "half_day" | "off",
    ) =>
      markAttendanceForUser(people.rita.userId, ORG, `${MONTH}-${date}`, [
        { staffId: welderId, status },
      ]);
    await mark("01", "present");
    await mark("02", "off");
    await mark("03", "present");
    await mark("04", "absent");
    await mark("05", "half_day");
  });

  test("days somebody was not marked are pointed out, up to yesterday", async () => {
    const everyone = (await listStaffForUser(owner, ORG)).length;
    const gaps = await getAttendanceGapsForUser(people.rita.userId, ORG, MONTH);
    // Only the welder was marked on the 1st; nobody at all on the 6th.
    assert.deepEqual(gaps[0], { date: `${MONTH}-01`, missing: everyone - 1 });
    assert.deepEqual(
      gaps.find((gap) => gap.date === `${MONTH}-06`),
      { date: `${MONTH}-06`, missing: everyone },
    );
    assert.equal(gaps.length, 31);

    // A day everyone is marked on is not a gap, and today never is.
    const staff = await listStaffForUser(owner, ORG);
    await markAttendanceForUser(
      people.rita.userId,
      ORG,
      `${MONTH}-01`,
      staff.map((person) => ({ staffId: person.id, status: "present" })),
    );
    assert.equal(
      (await getAttendanceGapsForUser(people.rita.userId, ORG, MONTH)).length,
      30,
    );
    const thisMonth = await getAttendanceGapsForUser(
      people.rita.userId,
      ORG,
      appDateValue().slice(0, 7),
    );
    assert.ok(thisMonth.every((gap) => gap.date < appDateValue()));
    assert.deepEqual(
      await getAttendanceGapsForUser(people.adam.userId, ORG, MONTH),
      [],
    );
  });

  test("attendance is counted as on the sheet: OFF with present, half days apart", async () => {
    const { welder } = await row(people.rita);
    assert.deepEqual(
      {
        present: welder.present,
        absent: welder.absent,
        half: welder.half,
        leave: welder.leave,
        notMarked: welder.notMarked,
      },
      { present: 3, absent: 1, half: 1, leave: 0, notMarked: 26 },
    );
    assert.match(welder.employeeCode, /^EMP-\d{4}$/);
  });

  test("overtime and medical count once approved, in the month they are about", async () => {
    const overtime = await createApprovalFormForUser(
      people.rita.userId,
      ORG,
      "overtime",
      {
        staffId: "",
        fields: { date: `${MONTH}-03` },
        lines: [{ staffId: welderId, hours: "3" }],
      },
    );
    const medical = await createApprovalFormForUser(
      people.rita.userId,
      ORG,
      "medical_claim",
      {
        staffId: welderId,
        fields: { date: `${MONTH}-10`, hospital: "Aster", total: "300" },
        lines: [],
      },
    );
    const waiting = await row(people.rita);
    assert.equal(waiting.welder.overtimeHours, 0);
    assert.equal(waiting.welder.medicalShare, 0);
    assert.equal(waiting.report.awaitingApproval, 2);

    for (const person of [people.abu, people.didar, people.tina]) {
      await sign(person, overtime.id);
    }
    for (const person of [people.tina, people.abu, people.didar]) {
      await sign(person, medical.id);
    }
    const approved = await row(people.rita);
    assert.equal(approved.welder.overtimeHours, 3);
    // The company pays 70% of a medical bill; the employee's 30% is his.
    assert.equal(approved.welder.medicalShare, 90);
    assert.equal(approved.report.awaitingApproval, 0);
    // Nothing of it leaks into another month.
    assert.equal((await row(people.rita, "2025-06")).welder.overtimeHours, 0);
  });

  test("overtime pay is on the report for those who may see pay, not for Reception", async () => {
    const forReception = await row(people.rita);
    assert.equal(forReception.report.showsPay, false);
    assert.equal(forReception.welder.overtimeAmount, null);

    const forOwner = await row(people.abu);
    assert.equal(forOwner.report.showsPay, true);
    // 1800 / 30 / 9 = 6.67 an hour, x 3 hours.
    assert.equal(forOwner.welder.overtimeAmount, 20.01);
  });

  test("a fine counts in the month the notice was raised, once approved", async () => {
    const fine = await createApprovalFormForUser(
      people.rita.userId,
      ORG,
      "fine_notice",
      {
        staffId: welderId,
        fields: { reason: "been late", amount: "75" },
        lines: [],
      },
    );
    for (const person of [people.adam, people.tina, people.abu, people.didar]) {
      await sign(person, fine.id);
    }
    const thisMonth = appDateValue().slice(0, 7);
    assert.equal((await row(people.rita, thisMonth)).welder.fines, 75);
    assert.equal((await row(people.rita)).welder.fines, 0);
  });

  test("the report is Reception's; other departments cannot open it", async () => {
    assert.equal(
      await getStaffMonthReportForUser(people.adam.userId, ORG, MONTH),
      null,
    );
    assert.equal(
      await getStaffMonthReportForUser(people.rita.userId, ORG, "May 2025"),
      null,
    );
  });
});
