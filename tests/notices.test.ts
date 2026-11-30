/**
 * Notices and warnings: an owner writes one for an employee and names who
 * signs it; it goes round them in turn; Reception then hands it over and
 * records how it reached the employee.
 */
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import postgres from "postgres";
import { namePositions, PASSWORD, PIN, refused } from "./helpers";
import { getAdminDatabaseUrl } from "@/db/admin-env";
import { listStaffActivityLogsForUser } from "@/lib/activity/queries";
import { authenticateUser } from "@/lib/auth/authenticate";
import { addDays } from "@/lib/datetime/calendar";
import { appDateValue } from "@/lib/datetime/format";
import type { StaffRoleKey } from "@/lib/departments/catalog";
import {
  createNoticeForUser,
  deliverNoticeForUser,
  getNoticeDocumentForUser,
  getNoticeDraftContextForUser,
  listNoticesAwaitingMySignature,
  listNoticesForUser,
  listNoticesToHandOver,
  listStaffNoticesForUser,
  signNoticeForUser,
  withdrawNoticeForUser,
} from "@/lib/notices/queries";
import type { NoticeInput } from "@/lib/notices/types";
import { createOrganizationForUser } from "@/lib/org/queries";
import { setApprovalPinForUser } from "@/lib/signoffs/credentials";
import {
  createStaffForUser,
  createStaffLoginForUser,
} from "@/lib/staff/queries";

const run = Date.now().toString(36);
const ORG = `ntc-${run}`;
const YEAR = appDateValue().slice(0, 4);
const TODAY = appDateValue();
const admin = postgres(getAdminDatabaseUrl(), { max: 1 });

let owner: string;
type Person = { userId: string; staffId: string };
const people = {} as Record<
  "rita" | "tina" | "sam" | "abu" | "didar" | "noor",
  Person
>;
let welderId: string;

async function addStaff(
  fullName: string,
  departmentKeys: StaffRoleKey[],
  jobTitle = "",
) {
  const staff = await createStaffForUser(owner, ORG, {
    fullName,
    email: "",
    phone: "",
    homeCountryContact: "",
    passportNumber: "",
    jobTitle,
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
  jobTitle = "",
): Promise<Person> {
  const staffId = await addStaff(name, departmentKeys, jobTitle);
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

const notice = (patch: Partial<NoticeInput> = {}): NoticeInput => ({
  staffId: welderId,
  kind: "warning",
  subject: "Repeated late arrival",
  body: "You arrived late on three days this week.\nThis must not happen again.",
  signerIds: [],
  ...patch,
});

const sign = (
  person: Person,
  noticeId: string,
  decision: "approved" | "rejected" = "approved",
  remarks = "",
) =>
  signNoticeForUser(person.userId, ORG, noticeId, {
    pin: PIN,
    decision,
    remarks,
  });

const ids = async (work: Promise<{ id: string }[]>) =>
  (await work).map((item) => item.id);

before(async () => {
  const [row] =
    await admin`select id from users where is_platform_admin limit 1`;
  assert.ok(row, "run `npm run db:seed` first");
  owner = row.id;
  await createOrganizationForUser(owner, { name: "Notice Works", code: ORG });

  people.rita = await addPerson("Rita", ["reception"]);
  people.tina = await addPerson("Tina", ["accounts"]);
  people.sam = await addPerson("Sam", ["sales"], "Sales Executive");
  people.abu = await addPerson("Abu", ["management"]);
  people.didar = await addPerson("Didar", ["management"]);
  people.noor = await addPerson("Noor", ["engineering"], "Draughtsman");
  welderId = await addStaff("Khairul Islam", ["workers"], "Welder");

  await namePositions(owner, ORG, {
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

describe("writing a notice", () => {
  test("those who run the company write it; others do not", async () => {
    for (const person of [people.rita, people.tina, people.sam]) {
      await refused(
        createNoticeForUser(person.userId, ORG, notice()),
        /permission/,
      );
      assert.equal(
        await getNoticeDraftContextForUser(person.userId, ORG),
        null,
      );
    }
  });

  test("it needs someone it is for, a subject and something to say", async () => {
    const write = (patch: Partial<NoticeInput>) =>
      createNoticeForUser(people.abu.userId, ORG, notice(patch));
    await refused(write({ staffId: "" }), /Select the employee/);
    await refused(write({ kind: "telling-off" }), /Choose what it is/);
    await refused(write({ subject: "  " }), /what it is about/);
    await refused(write({ body: "" }), /what the employee is being told/);
  });

  test("whoever signs it is active, has a login, and is neither its writer nor the employee", async () => {
    const context = await getNoticeDraftContextForUser(people.abu.userId, ORG);
    assert.ok(context);
    // People on the chart sign under their position, others their profession.
    const labels = Object.fromEntries(
      context.signers.map((signer) => [signer.fullName, signer.label]),
    );
    assert.equal(labels.Didar, "Managing Director");
    assert.equal(labels.Tina, "Accountant");
    assert.equal(labels.Sam, "Sales Executive");
    assert.equal(labels.Abu, undefined, "the writer is not offered");
    assert.equal(labels["Khairul Islam"], undefined, "no login, no signature");

    const write = (signerIds: string[], staffId = welderId) =>
      createNoticeForUser(
        people.abu.userId,
        ORG,
        notice({ signerIds, staffId }),
      );
    await refused(write([welderId]), /cannot sign/);
    await refused(write([people.abu.staffId]), /You sign it by issuing it/);
    await refused(
      write([people.noor.staffId], people.noor.staffId),
      /does not sign it as an approver/,
    );
  });
});

describe("a notice goes round its signers, then to Reception", () => {
  let noticeId: string;

  test("issuing it signs the writer's box and sends it to the first person named", async () => {
    const created = await createNoticeForUser(
      people.abu.userId,
      ORG,
      notice({ signerIds: [people.didar.staffId, people.tina.staffId] }),
    );
    noticeId = created.id;
    assert.equal(created.referenceNo, `NTC/${YEAR}/0001`);
    assert.equal(created.status, "pending");
    assert.equal(created.state, "Waiting for Didar to sign");

    const document = await getNoticeDocumentForUser(
      people.abu.userId,
      ORG,
      noticeId,
    );
    assert.deepEqual(
      document!.signoffs.steps.map((step) => [
        step.label,
        step.signed?.name ?? null,
      ]),
      [
        ["Issued by", "Abu"],
        ["Managing Director", null],
        ["Accountant", null],
      ],
    );
    assert.deepEqual(document!.employee, {
      fullName: "Khairul Islam",
      jobTitle: "Welder",
      employeeCode: document!.employee.employeeCode,
    });
    assert.match(document!.employee.employeeCode, /^EMP-/);
  });

  test("it is on the next signer's home screen only, and they sign in turn", async () => {
    assert.deepEqual(
      await ids(listNoticesAwaitingMySignature(people.didar.userId, ORG)),
      [noticeId],
    );
    assert.deepEqual(
      await listNoticesAwaitingMySignature(people.tina.userId, ORG),
      [],
    );
    await refused(sign(people.tina, noticeId), /not your turn/);
    await refused(sign(people.sam, noticeId), /not your turn/);

    assert.equal(await sign(people.didar, noticeId), "pending");
    assert.deepEqual(
      await ids(listNoticesAwaitingMySignature(people.tina.userId, ORG)),
      [noticeId],
    );
  });

  test("Reception does not see it while it is still being signed", async () => {
    assert.deepEqual(await listNoticesForUser(people.rita.userId, ORG), []);
    assert.deepEqual(await listNoticesToHandOver(people.rita.userId, ORG), []);
    assert.equal(
      await getNoticeDocumentForUser(people.rita.userId, ORG, noticeId),
      null,
    );
    // Its signers and the owners do.
    for (const person of [people.tina, people.didar, people.abu]) {
      assert.ok(await getNoticeDocumentForUser(person.userId, ORG, noticeId));
    }
    assert.equal(
      await getNoticeDocumentForUser(people.sam.userId, ORG, noticeId),
      null,
    );
  });

  test("signed by everyone, it is Reception's to hand over", async () => {
    assert.equal(await sign(people.tina, noticeId), "ready");
    assert.deepEqual(await ids(listNoticesForUser(people.rita.userId, ORG)), [
      noticeId,
    ]);
    assert.deepEqual(
      await ids(listNoticesToHandOver(people.rita.userId, ORG)),
      [noticeId],
    );
    // On Reception's home screen, not on that of everyone who can open it.
    assert.deepEqual(await listNoticesToHandOver(people.abu.userId, ORG), []);

    const document = await getNoticeDocumentForUser(
      people.rita.userId,
      ORG,
      noticeId,
    );
    assert.equal(document!.state, "Ready to hand over");
    assert.equal(document!.canDeliver, true);
    assert.equal(document!.canWithdraw, false);
    assert.ok(document!.signoffs.steps.every((step) => step.signed));
    await refused(sign(people.tina, noticeId), /no longer being signed/);
  });

  test("Reception records how and when it reached the employee", async () => {
    const hand = (
      person: Person,
      patch: Partial<Parameters<typeof deliverNoticeForUser>[3]> = {},
    ) =>
      deliverNoticeForUser(person.userId, ORG, noticeId, {
        method: "handed",
        deliveredOn: TODAY,
        note: "",
        ...patch,
      });
    await refused(hand(people.tina), /permission/);
    await refused(hand(people.rita, { method: "by pigeon" }), /how it reached/);
    await refused(
      hand(people.rita, { deliveredOn: addDays(TODAY, 1) }),
      /the day it reached/,
    );
    await refused(
      hand(people.rita, { deliveredOn: addDays(TODAY, -3) }),
      /before it was issued/,
    );
    await refused(hand(people.rita, { method: "sent" }), /how it was sent/);

    await hand(people.rita, {
      method: "refused",
      note: "In front of the foreman",
    });
    const document = await getNoticeDocumentForUser(
      people.rita.userId,
      ORG,
      noticeId,
    );
    assert.equal(document!.status, "delivered");
    assert.equal(document!.deliveryMethod, "refused");
    assert.equal(document!.deliveredByName, "Rita");
    assert.equal(document!.deliveryNote, "In front of the foreman");
    assert.match(document!.state, /^Handed over \d\d-\d\d-\d{4}$/);
    assert.deepEqual(await listNoticesToHandOver(people.rita.userId, ORG), []);

    await refused(hand(people.rita), /already been handed over/);
    await refused(
      withdrawNoticeForUser(people.abu.userId, ORG, noticeId),
      /already reached the employee/,
    );
  });

  test("everything done to it is in the log, with who did it", async () => {
    const lines = (await listStaffActivityLogsForUser(owner, ORG))
      .filter((item) => item.category === "notice")
      .slice(0, 4)
      .reverse()
      .map((item) => [
        item.action,
        item.status,
        item.actorName,
        item.staffName,
        item.summary,
      ]);
    const summary = `Warning Letter NTC/${YEAR}/0001`;
    assert.deepEqual(lines, [
      ["issued", "pending", "Abu", "Khairul Islam", summary],
      ["signed", "pending", "Didar", "Khairul Islam", summary],
      ["signed", "ready", "Tina", "Khairul Islam", summary],
      ["delivered", "delivered", "Rita", "Khairul Islam", summary],
    ]);
  });

  test("it is on the employee's record", async () => {
    assert.deepEqual(
      await ids(listStaffNoticesForUser(people.abu.userId, ORG, welderId)),
      [noticeId],
    );
    assert.deepEqual(
      await listStaffNoticesForUser(people.rita.userId, ORG, welderId),
      [],
    );
  });
});

describe("other ways a notice can go", () => {
  test("with nobody else to sign, it goes straight to Reception", async () => {
    const created = await createNoticeForUser(
      people.didar.userId,
      ORG,
      notice({ kind: "notice", subject: "Change of working hours" }),
    );
    assert.equal(created.status, "ready");
    assert.ok(
      (await ids(listNoticesToHandOver(people.rita.userId, ORG))).includes(
        created.id,
      ),
    );
  });

  test("a signer who rejects it stops it; it never reaches Reception", async () => {
    const created = await createNoticeForUser(
      people.abu.userId,
      ORG,
      notice({
        kind: "final_warning",
        signerIds: [people.sam.staffId, people.didar.staffId],
      }),
    );
    await refused(
      sign(people.sam, created.id, "rejected"),
      /Give a reason for rejecting/,
    );
    assert.equal(
      await sign(people.sam, created.id, "rejected", "Not his fault"),
      "rejected",
    );
    assert.deepEqual(
      await listNoticesAwaitingMySignature(people.didar.userId, ORG),
      [],
    );
    assert.ok(
      !(await ids(listNoticesForUser(people.rita.userId, ORG))).includes(
        created.id,
      ),
    );
    const document = await getNoticeDocumentForUser(
      people.abu.userId,
      ORG,
      created.id,
    );
    assert.equal(document!.state, "Rejected by a signer");
    assert.equal(document!.signoffs.status, "rejected");
    assert.equal(document!.canWithdraw, true);
  });

  test("the owners take one back before it reaches the employee", async () => {
    const created = await createNoticeForUser(
      people.abu.userId,
      ORG,
      notice({ signerIds: [people.didar.staffId] }),
    );
    await refused(
      withdrawNoticeForUser(people.rita.userId, ORG, created.id),
      /permission/,
    );
    await withdrawNoticeForUser(people.didar.userId, ORG, created.id);
    assert.deepEqual(
      await listNoticesAwaitingMySignature(people.didar.userId, ORG),
      [],
    );
    await refused(sign(people.didar, created.id), /no longer being signed/);
    const document = await getNoticeDocumentForUser(
      people.abu.userId,
      ORG,
      created.id,
    );
    assert.equal(document!.status, "withdrawn");
    assert.equal(document!.canDeliver, false);
  });

  test("the employee can open their own notice once it has reached them, not before", async () => {
    const created = await createNoticeForUser(
      people.abu.userId,
      ORG,
      notice({ staffId: people.noor.staffId, kind: "notice" }),
    );
    assert.equal(
      await getNoticeDocumentForUser(people.noor.userId, ORG, created.id),
      null,
    );
    await deliverNoticeForUser(people.rita.userId, ORG, created.id, {
      method: "sent",
      deliveredOn: TODAY,
      note: "By WhatsApp",
    });
    const document = await getNoticeDocumentForUser(
      people.noor.userId,
      ORG,
      created.id,
    );
    assert.ok(document);
    assert.match(document.state, /^Sent \d\d-\d\d-\d{4}$/);
    assert.equal(document.canDeliver, false);
    assert.equal(document.canWithdraw, false);
    // Someone else's notice stays closed to them.
    const other = (await listNoticesForUser(people.abu.userId, ORG)).find(
      (item) => item.staffId === welderId && item.status === "delivered",
    );
    assert.equal(
      await getNoticeDocumentForUser(people.noor.userId, ORG, other!.id),
      null,
    );
  });
});
