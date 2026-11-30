import "server-only";

import { and, asc, desc, eq, gte, lt, lte, ne } from "drizzle-orm";
import { withTenantContext, type DbTransaction } from "@/db/client";
import {
  organizationSettings,
  staffDepartmentAssignments,
  staffMembers,
  vacationRequests,
} from "@/db/schema";
import { assertCan, can } from "@/lib/access/access";
import { insertStaffActivityLog } from "@/lib/activity/record";
import {
  addDays,
  durationInYearsAndMonths,
  isIsoDate,
} from "@/lib/datetime/calendar";
import { appDateValue, formatFormDate } from "@/lib/datetime/format";
import { departmentLabel } from "@/lib/departments/catalog";
import { UserError } from "@/lib/errors";
import { isUuid } from "@/lib/ids";
import { requireOrg, resolveOrg, type ResolvedOrg } from "@/lib/org/resolve";
import type { SignoffDecision } from "@/lib/signoffs/chains";
import { verifyApprovalPin } from "@/lib/signoffs/credentials";
import {
  assertChainStaffed,
  isSignerOf,
  loadSignoffState,
  signAsPreparer,
  signNextStep,
} from "@/lib/signoffs/queries";
import {
  leaveBalanceOn,
  leaveDaysLate,
  leaveDaysTaken,
  type LeaveAccount,
} from "@/lib/vacation/balance";
import {
  leaveTypeLabel,
  type LeaveBalanceRow,
  type LeaveDocument,
  type LeaveDraftContext,
  type LeaveType,
  type VacationRequestInput,
  type VacationRequestView,
  type VacationStatus,
} from "@/lib/vacation/types";
import { normalizeVacationRequestInput } from "@/lib/vacation/validate";

const DOCUMENT_TYPE = "leave_request";

type RequestRow = typeof vacationRequests.$inferSelect;

function toView(
  row: RequestRow,
  staff: { fullName: string; jobTitle: string },
): VacationRequestView {
  return {
    id: row.id,
    staffId: row.staffId,
    staffName: staff.fullName,
    staffJobTitle: staff.jobTitle,
    startDate: row.startDate,
    endDate: row.endDate,
    returnDate: addDays(row.endDate, 1),
    dayCount: row.dayCount,
    leaveType: row.leaveType as LeaveType,
    reason: row.reason,
    status: row.status as VacationStatus,
    createdAt: row.createdAt.toISOString(),
    returnedOn: row.returnedOn,
    daysLate: leaveDaysLate(row),
    daysTaken: leaveDaysTaken(row),
  };
}

/**
 * What everyone's annual leave balance is worked out from: where the count
 * starts, what was in hand then, and the annual leave approved since.
 */
async function loadLeaveAccounts(
  tx: DbTransaction,
  organizationId: string,
): Promise<Map<string, LeaveAccount>> {
  const [settings] = await tx
    .select({ perYear: organizationSettings.annualLeaveDays })
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId))
    .limit(1);
  const perYear = settings?.perYear ?? 30;

  const people = await tx
    .select({
      id: staffMembers.id,
      joinedOn: staffMembers.joinedOn,
      opening: staffMembers.leaveOpeningBalance,
      openingDate: staffMembers.leaveOpeningDate,
    })
    .from(staffMembers)
    .where(eq(staffMembers.organizationId, organizationId));
  const leaves = await tx
    .select()
    .from(vacationRequests)
    .where(
      and(
        eq(vacationRequests.organizationId, organizationId),
        eq(vacationRequests.status, "approved"),
        eq(vacationRequests.leaveType, "annual"),
      ),
    );

  return new Map(
    people.map((person) => {
      // A balance brought forward starts the count afresh on its day.
      const from = person.openingDate ?? person.joinedOn ?? "";
      return [
        person.id,
        {
          from,
          opening: person.openingDate ? Number(person.opening) : 0,
          perYear,
          taken: leaves
            .filter(
              (leave) =>
                leave.staffId === person.id && from && leave.startDate >= from,
            )
            .reduce((days, leave) => days + leaveDaysTaken(leave), 0),
        },
      ];
    }),
  );
}

/** Everyone's annual leave: earned, taken and in hand today. */
export async function listLeaveBalancesForUser(
  userId: string,
  orgCode: string,
): Promise<LeaveBalanceRow[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];

    const accounts = await loadLeaveAccounts(tx, org.id);
    const today = appDateValue();
    const people = await tx
      .select({
        id: staffMembers.id,
        fullName: staffMembers.fullName,
        employeeCode: staffMembers.employeeCode,
        joinedOn: staffMembers.joinedOn,
      })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.organizationId, org.id),
          eq(staffMembers.status, "active"),
        ),
      )
      .orderBy(asc(staffMembers.fullName));

    return people.map((person) => {
      const account = accounts.get(person.id)!;
      const balance = leaveBalanceOn(account, today);
      return {
        staffId: person.id,
        fullName: person.fullName,
        employeeCode: person.employeeCode,
        joinedOn: person.joinedOn ?? "",
        from: account.from,
        opening: account.opening,
        earned: balance?.earned ?? 0,
        taken: account.taken,
        balance: balance?.balance ?? null,
      };
    });
  });
}

/**
 * Bring a balance forward for someone: the annual leave they had in hand on
 * a day, from before the system kept count. Their leave is counted from
 * that day on. Clearing the day counts from the joining date again.
 */
export async function setLeaveOpeningForUser(
  userId: string,
  orgCode: string,
  staffId: string,
  input: { balance: string; asOf: string },
): Promise<LeaveBalanceRow> {
  const asOf = String(input.asOf ?? "").trim();
  const balance = Number(String(input.balance ?? "").trim() || "0");
  if (asOf && (!isIsoDate(asOf) || asOf > appDateValue())) {
    throw new UserError("Enter the day the balance was counted on.");
  }
  if (Number.isNaN(balance) || balance < -365 || balance > 365) {
    throw new UserError("Enter the days in hand as a number.");
  }
  if (!asOf && balance !== 0) {
    throw new UserError("Say on which day that balance was in hand.");
  }

  await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.manageStaff(org.access));
    const [staff] = isUuid(staffId)
      ? await tx
          .select({ id: staffMembers.id })
          .from(staffMembers)
          .where(
            and(
              eq(staffMembers.id, staffId),
              eq(staffMembers.organizationId, org.id),
            ),
          )
          .limit(1)
      : [];
    if (!staff) throw new UserError("Staff member not found.");
    await tx
      .update(staffMembers)
      .set({
        leaveOpeningBalance: (asOf ? balance : 0).toFixed(1),
        leaveOpeningDate: asOf || null,
        updatedAt: new Date(),
      })
      .where(eq(staffMembers.id, staff.id));
    await insertStaffActivityLog(tx, {
      organizationId: org.id,
      staffId: staff.id,
      category: "vacation",
      action: "balance_set",
      summary: "Leave balance brought forward",
      details: asOf
        ? `${balance} days in hand on ${formatFormDate(asOf)}`
        : "Counted from the joining date",
      referenceType: "staff_member",
      referenceId: staff.id,
      actorUserId: userId,
    });
  });

  const row = (await withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    const account = (await loadLeaveAccounts(tx, org.id)).get(staffId)!;
    const [person] = await tx
      .select({
        fullName: staffMembers.fullName,
        employeeCode: staffMembers.employeeCode,
        joinedOn: staffMembers.joinedOn,
      })
      .from(staffMembers)
      .where(eq(staffMembers.id, staffId))
      .limit(1);
    const balanceNow = leaveBalanceOn(account, appDateValue());
    return {
      staffId,
      fullName: person!.fullName,
      employeeCode: person!.employeeCode,
      joinedOn: person!.joinedOn ?? "",
      from: account.from,
      opening: account.opening,
      earned: balanceNow?.earned ?? 0,
      taken: account.taken,
      balance: balanceNow?.balance ?? null,
    };
  })) satisfies LeaveBalanceRow;
  return row;
}

/** One person's annual leave balance, for their staff record. */
export async function getLeaveBalanceForUser(
  userId: string,
  orgCode: string,
  staffId: string,
): Promise<LeaveBalanceRow | null> {
  if (!isUuid(staffId)) return null;
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.manageStaff(org.access)) return null;
    const account = (await loadLeaveAccounts(tx, org.id)).get(staffId);
    const [person] = await tx
      .select({
        fullName: staffMembers.fullName,
        employeeCode: staffMembers.employeeCode,
        joinedOn: staffMembers.joinedOn,
      })
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.id, staffId),
          eq(staffMembers.organizationId, org.id),
        ),
      )
      .limit(1);
    if (!account || !person) return null;
    const balance = leaveBalanceOn(account, appDateValue());
    return {
      staffId,
      fullName: person.fullName,
      employeeCode: person.employeeCode,
      joinedOn: person.joinedOn ?? "",
      from: account.from,
      opening: account.opening,
      earned: balance?.earned ?? 0,
      taken: account.taken,
      balance: balance?.balance ?? null,
    };
  });
}

/**
 * Reception confirms the day someone was back on duty after their leave.
 * Back later than due is recorded as late; back early gives the unused days
 * back to their balance.
 */
export async function confirmLeaveReturnForUser(
  userId: string,
  orgCode: string,
  requestId: string,
  input: { returnedOn: string; note: string },
): Promise<VacationRequestView> {
  const note = String(input.note ?? "").trim();
  if (!isIsoDate(input.returnedOn) || input.returnedOn > appDateValue()) {
    throw new UserError("Enter the day they were back on duty.");
  }
  if (note.length > 300) throw new UserError("The note is too long.");

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    const [found] = isUuid(requestId)
      ? await tx
          .select({
            request: vacationRequests,
            fullName: staffMembers.fullName,
            jobTitle: staffMembers.jobTitle,
          })
          .from(vacationRequests)
          .innerJoin(staffMembers, eq(staffMembers.id, vacationRequests.staffId))
          .where(
            and(
              eq(vacationRequests.id, requestId),
              eq(vacationRequests.organizationId, org.id),
            ),
          )
          .limit(1)
      : [];
    if (!found) throw new UserError("Leave request not found.");
    const { request } = found;
    if (request.status !== "approved") {
      throw new UserError("Only approved leave has a return to confirm.");
    }
    if (input.returnedOn <= request.startDate) {
      throw new UserError(
        "They cannot be back before the leave started. If the leave was not taken, say so in the note and enter the day after it started.",
      );
    }

    const [updated] = await tx
      .update(vacationRequests)
      .set({
        returnedOn: input.returnedOn,
        returnNote: note,
        updatedAt: new Date(),
      })
      .where(eq(vacationRequests.id, request.id))
      .returning();
    const late = leaveDaysLate(updated!);
    const due = addDays(request.endDate, 1);
    await insertStaffActivityLog(tx, {
      organizationId: org.id,
      staffId: request.staffId,
      category: "vacation",
      action: "returned",
      summary:
        late > 0
          ? `Back from leave ${late} ${late === 1 ? "day" : "days"} late`
          : input.returnedOn < due
            ? "Back from leave early"
            : "Back from leave on time",
      details: [
        `Due ${formatFormDate(due)}, back ${formatFormDate(input.returnedOn)}`,
        note,
      ]
        .filter(Boolean)
        .join(" · "),
      status: "approved",
      dayCount: leaveDaysTaken(updated!),
      referenceType: "vacation_request",
      referenceId: request.id,
      actorUserId: userId,
    });
    return toView(updated!, found);
  });
}

async function loadRequests(
  tx: DbTransaction,
  organizationId: string,
  filter: { staffId?: string; status?: VacationStatus } = {},
): Promise<VacationRequestView[]> {
  const rows = await tx
    .select({
      request: vacationRequests,
      fullName: staffMembers.fullName,
      jobTitle: staffMembers.jobTitle,
    })
    .from(vacationRequests)
    .innerJoin(staffMembers, eq(staffMembers.id, vacationRequests.staffId))
    .where(
      and(
        eq(vacationRequests.organizationId, organizationId),
        filter.staffId
          ? eq(vacationRequests.staffId, filter.staffId)
          : undefined,
        filter.status ? eq(vacationRequests.status, filter.status) : undefined,
      ),
    )
    .orderBy(desc(vacationRequests.createdAt));

  return rows.map((row) => toView(row.request, row));
}

/** Every leave request of the company, for Reception. */
export async function listOrgVacationRequestsForUser(
  userId: string,
  orgCode: string,
): Promise<VacationRequestView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return [];
    return loadRequests(tx, org.id);
  });
}

/** One person's leave history, for their staff page. */
export async function listStaffVacationRequestsForUser(
  userId: string,
  orgCode: string,
  staffId: string,
): Promise<VacationRequestView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.manageStaff(org.access) || !isUuid(staffId)) return [];
    return loadRequests(tx, org.id, { staffId });
  });
}

/** Leave requests whose next signature is the signed-in person's. */
export async function listVacationsAwaitingMySignature(
  userId: string,
  orgCode: string,
): Promise<VacationRequestView[]> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return [];

    const pending = await loadRequests(tx, org.id, { status: "pending" });
    const mine: VacationRequestView[] = [];
    for (const request of pending) {
      const state = await loadSignoffState(tx, org, DOCUMENT_TYPE, request.id, {
        finished: false,
      });
      if (state.canSign) mine.push(request);
    }
    return mine;
  });
}

export async function createVacationRequestForUser(
  userId: string,
  orgCode: string,
  input: VacationRequestInput,
): Promise<VacationRequestView> {
  const normalized = normalizeVacationRequestInput(input);

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    assertCan(can.useReception(org.access));
    await assertChainStaffed(tx, org, DOCUMENT_TYPE);

    const [staff] = await tx
      .select()
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.id, normalized.staffId),
          eq(staffMembers.organizationId, org.id),
        ),
      )
      .limit(1);
    if (!staff) {
      throw new UserError("Employee not found.");
    }
    if (staff.joinedOn && normalized.startDate < staff.joinedOn) {
      throw new UserError("The leave starts before this person joined.");
    }

    // One leave at a time: nothing pending or approved may overlap.
    const [overlap] = await tx
      .select({ id: vacationRequests.id })
      .from(vacationRequests)
      .where(
        and(
          eq(vacationRequests.staffId, staff.id),
          ne(vacationRequests.status, "rejected"),
          lte(vacationRequests.startDate, normalized.endDate),
          gte(vacationRequests.endDate, normalized.startDate),
        ),
      )
      .limit(1);
    if (overlap) {
      throw new UserError(
        `${staff.fullName} already has a leave request covering some of these days.`,
      );
    }

    const [created] = await tx
      .insert(vacationRequests)
      .values({
        organizationId: org.id,
        staffId: staff.id,
        startDate: normalized.startDate,
        endDate: normalized.endDate,
        dayCount: normalized.dayCount,
        leaveType: normalized.leaveType,
        reason: normalized.reason,
        jobHandledBy: normalized.jobHandledBy,
        leaveAvailableDays: normalized.leaveAvailableDays,
        officeComments: normalized.officeComments,
        requestedByUserId: userId,
      })
      .returning();
    await signAsPreparer(tx, org, userId, DOCUMENT_TYPE, created!.id);

    await insertStaffActivityLog(tx, {
      organizationId: org.id,
      staffId: staff.id,
      category: "vacation",
      action: "requested",
      summary: "Vacation requested",
      details: describeLeave(created!),
      status: "pending",
      dayCount: normalized.dayCount,
      referenceType: "vacation_request",
      referenceId: created!.id,
      actorUserId: userId,
    });

    return toView(created!, staff);
  });
}

function describeLeave(row: RequestRow): string {
  const type = leaveTypeLabel(row.leaveType);
  return row.reason ? `${type} · ${row.reason}` : type;
}

async function findRequest(
  tx: DbTransaction,
  org: ResolvedOrg,
  requestId: string,
) {
  if (!isUuid(requestId)) return null;
  const [row] = await tx
    .select({ request: vacationRequests, staff: staffMembers })
    .from(vacationRequests)
    .innerJoin(staffMembers, eq(staffMembers.id, vacationRequests.staffId))
    .where(
      and(
        eq(vacationRequests.id, requestId),
        eq(vacationRequests.organizationId, org.id),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * The Leave Request Application form with its signatures. Open to Reception
 * and leadership, to the person the leave is for, and to whoever signs next.
 */
export async function getLeaveDocumentForUser(
  userId: string,
  orgCode: string,
  requestId: string,
): Promise<LeaveDocument | null> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org) return null;
    const found = await findRequest(tx, org, requestId);
    if (!found) return null;
    const { request, staff } = found;

    const signoffs = await loadSignoffState(tx, org, DOCUMENT_TYPE, request.id, {
      finished: request.status !== "pending",
    });
    const mayView =
      can.useReception(org.access) ||
      staff.id === org.access.staffId ||
      (await isSignerOf(tx, org, userId, DOCUMENT_TYPE, request.id));
    if (!mayView) return null;

    const departments = await tx
      .select({ key: staffDepartmentAssignments.departmentKey })
      .from(staffDepartmentAssignments)
      .where(eq(staffDepartmentAssignments.staffId, staff.id));

    const [previous] = await tx
      .select({
        endDate: vacationRequests.endDate,
        returnedOn: vacationRequests.returnedOn,
      })
      .from(vacationRequests)
      .where(
        and(
          eq(vacationRequests.staffId, staff.id),
          eq(vacationRequests.status, "approved"),
          lt(vacationRequests.endDate, request.startDate),
        ),
      )
      .orderBy(desc(vacationRequests.endDate))
      .limit(1);

    const [settings] = await tx
      .select({
        nameArabic: organizationSettings.nameArabic,
        logoImage: organizationSettings.logoImage,
      })
      .from(organizationSettings)
      .where(eq(organizationSettings.organizationId, org.id))
      .limit(1);

    return {
      ...toView(request, staff),
      company: {
        name: org.name,
        nameArabic: settings?.nameArabic ?? "",
        logoImage: settings?.logoImage ?? null,
      },
      employee: {
        designation: staff.jobTitle,
        department: departments
          .map((item) => departmentLabel(item.key))
          .join(", "),
        localContact: staff.phone,
        homeCountryContact: staff.homeCountryContact,
        passportNumber: staff.passportNumber,
        joinedOn: staff.joinedOn ?? "",
        workingDuration: staff.joinedOn
          ? durationInYearsAndMonths(staff.joinedOn, request.startDate)
          : "",
        previousReturn: previous
          ? (previous.returnedOn ?? addDays(previous.endDate, 1))
          : "",
      },
      jobHandledBy: request.jobHandledBy,
      leaveAvailableDays: request.leaveAvailableDays,
      officeComments: request.officeComments,
      signoffs,
    };
  });
}

/**
 * Everything the screen needs to show a new leave request as its form while
 * it is being filled in. Only for people who may raise one.
 */
export async function getLeaveDraftContextForUser(
  userId: string,
  orgCode: string,
): Promise<LeaveDraftContext | null> {
  return withTenantContext(userId, async (tx) => {
    const org = await resolveOrg(tx, userId, orgCode);
    if (!org || !can.useReception(org.access)) return null;

    const staff = await tx
      .select()
      .from(staffMembers)
      .where(
        and(
          eq(staffMembers.organizationId, org.id),
          eq(staffMembers.status, "active"),
        ),
      )
      .orderBy(asc(staffMembers.fullName));
    const departments = await tx
      .select({
        staffId: staffDepartmentAssignments.staffId,
        key: staffDepartmentAssignments.departmentKey,
      })
      .from(staffDepartmentAssignments)
      .innerJoin(
        staffMembers,
        eq(staffMembers.id, staffDepartmentAssignments.staffId),
      )
      .where(eq(staffMembers.organizationId, org.id));
    const accounts = await loadLeaveAccounts(tx, org.id);
    const approved = await tx
      .select({
        staffId: vacationRequests.staffId,
        endDate: vacationRequests.endDate,
        returnedOn: vacationRequests.returnedOn,
      })
      .from(vacationRequests)
      .where(
        and(
          eq(vacationRequests.organizationId, org.id),
          eq(vacationRequests.status, "approved"),
        ),
      );
    const [settings] = await tx
      .select({
        nameArabic: organizationSettings.nameArabic,
        logoImage: organizationSettings.logoImage,
      })
      .from(organizationSettings)
      .where(eq(organizationSettings.organizationId, org.id))
      .limit(1);

    return {
      company: {
        name: org.name,
        nameArabic: settings?.nameArabic ?? "",
        logoImage: settings?.logoImage ?? null,
      },
      // Nobody has signed a request that does not exist yet.
      signoffs: await loadSignoffState(
        tx,
        org,
        DOCUMENT_TYPE,
        crypto.randomUUID(),
        { finished: false },
      ),
      employees: staff.map((person) => ({
        id: person.id,
        fullName: person.fullName,
        designation: person.jobTitle,
        department: departments
          .filter((item) => item.staffId === person.id)
          .map((item) => departmentLabel(item.key))
          .join(", "),
        localContact: person.phone,
        homeCountryContact: person.homeCountryContact,
        passportNumber: person.passportNumber,
        joinedOn: person.joinedOn ?? "",
        previousLeaves: approved
          .filter((item) => item.staffId === person.id)
          .map((item) => ({
            endDate: item.endDate,
            backOn: item.returnedOn ?? addDays(item.endDate, 1),
          })),
        leaveAccount: accounts.get(person.id)!,
      })),
    };
  });
}

/** Approve or reject as the next signer, confirming with the approval PIN. */
export async function signVacationRequestForUser(
  userId: string,
  orgCode: string,
  requestId: string,
  input: { pin: string; decision: SignoffDecision; remarks: string },
): Promise<VacationStatus> {
  await verifyApprovalPin(userId, input.pin);

  return withTenantContext(userId, async (tx) => {
    const org = await requireOrg(tx, userId, orgCode);
    const found = await findRequest(tx, org, requestId);
    if (!found) throw new UserError("Leave request not found.");
    const { request } = found;

    const state = await signNextStep(
      tx,
      org,
      userId,
      DOCUMENT_TYPE,
      request.id,
      input,
    );

    if (state.status !== "pending") {
      await recordOutcome(tx, org, userId, request, state.status);
    }

    return state.status;
  });
}

/** Write down how a leave request ended. */
async function recordOutcome(
  tx: DbTransaction,
  org: ResolvedOrg,
  userId: string,
  request: RequestRow,
  status: "approved" | "rejected",
) {
  await tx
    .update(vacationRequests)
    .set({ status, updatedAt: new Date() })
    .where(eq(vacationRequests.id, request.id));
  await insertStaffActivityLog(tx, {
    organizationId: org.id,
    staffId: request.staffId,
    category: "vacation",
    action: status,
    summary: status === "approved" ? "Vacation approved" : "Vacation rejected",
    details: describeLeave(request),
    status,
    dayCount: request.dayCount,
    referenceType: "vacation_request",
    referenceId: request.id,
    actorUserId: userId,
  });
}

/**
 * After the organisation chart changed: leave requests that were only
 * waiting for a position that is no longer on it are approved. Returns how
 * many.
 */
export async function settleVacationRequests(
  tx: DbTransaction,
  org: ResolvedOrg,
  userId: string,
): Promise<number> {
  const pending = await tx
    .select()
    .from(vacationRequests)
    .where(
      and(
        eq(vacationRequests.organizationId, org.id),
        eq(vacationRequests.status, "pending"),
      ),
    );

  let settled = 0;
  for (const request of pending) {
    const state = await loadSignoffState(tx, org, DOCUMENT_TYPE, request.id, {
      finished: false,
    });
    if (state.status === "approved") {
      await recordOutcome(tx, org, userId, request, "approved");
      settled += 1;
    }
  }
  return settled;
}
